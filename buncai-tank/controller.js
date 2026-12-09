// buncai-tank — original controller by Muse (muse-spark) for Hendra / buncai.
// Season 3 aware: passability always read from h.rules.terrainSpeed[class] > 0
// (buildings are class 8 and impassable), centre opens late, MBT ammo is finite,
// moving hulls disperse direct fire, and friendly hulls block firing lanes.
//
// Plan: precompute Dijkstra distance fields from every objective and both spawns
// in hello(); fast units take the home flank, the armoured group takes the heavy
// centre (or the best flank), all guns focus one led target, hulls advance while
// reloading and brake to a halt to shoot with front armour towards the threat.

const FP = 65536, FULL = 4096;
const DRAFT = ["mbt", "mbt", "scout", "scout"];

let R, M, SIDE, W, H, PASS, CLEAR, FIELDS, OBJ, OWN_SPAWN, FOE_SPAWN, CENTRE_OPEN;
let memory = new Map();      // enemy id -> last seen {x,y,kind,hpFrac,tick,heading,speed}
let unitState = new Map();   // own id -> {blockedUntil, dir, role, objIdx, lastHp}
let startTick = 0;

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
const angleTo = (ax, ay, bx, by) => Math.round(Math.atan2(by - ay, bx - ax) / (2 * Math.PI) * FULL) & (FULL - 1);
function angDiff(a, b) { const d = (b - a) & (FULL - 1); return d > FULL / 2 ? d - FULL : d; }
const tileOf = (x, y) => [clamp(Math.floor(x / FP), 0, W - 1), clamp(Math.floor(y / FP), 0, H - 1)];

function passableXY(x, y) {
  const tx = Math.floor(x / FP), ty = Math.floor(y / FP);
  if (tx < 0 || ty < 0 || tx >= W || ty >= H) return false;
  return PASS[ty * W + tx] === 1;
}
function groundH(tx, ty) {
  const g = M.ground || M.heights;
  return g[clamp(ty, 0, H - 1) * W + clamp(tx, 0, W - 1)] || 0;
}

// Dijkstra over passable tiles; cost favours roads, avoids hugging walls.
function makeField(sx, sy) {
  const field = new Float32Array(W * H).fill(Infinity);
  // seed at nearest passable tile (spiral out if the centre tile is blocked)
  let seed = -1;
  for (let r = 0; r < 8 && seed < 0; r++)
    for (let dy = -r; dy <= r && seed < 0; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const x = sx + dx, y = sy + dy;
        if (x >= 0 && y >= 0 && x < W && y < H && PASS[y * W + x]) { seed = y * W + x; break; }
      }
  if (seed < 0) return field;
  const heap = [seed]; field[seed] = 0;
  const push = v => { heap.push(v); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (field[heap[p]] <= field[heap[i]]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < heap.length && field[heap[l]] < field[heap[m]]) m = l; if (r < heap.length && field[heap[r]] < field[heap[m]]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  while (heap.length) {
    const cur = pop(), cx = cur % W, cy = (cur / W) | 0, cd = field[cur];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const ni = ny * W + nx;
      if (!PASS[ni]) continue;
      if (dx && dy && (!PASS[cy * W + nx] || !PASS[ny * W + cx])) continue; // no corner cutting
      const speed = Math.max(0.2, (R.terrainSpeed[M.terrain[ni]] || FP) / FP);
      const nd = cd + Math.hypot(dx, dy) / speed + (CLEAR[ni] ? 0 : 0.45);
      if (nd < field[ni] - 1e-6) { field[ni] = nd; push(ni); }
    }
  }
  return field;
}

function fieldAt(field, x, y) { const [tx, ty] = tileOf(x, y); return field[ty * W + tx]; }

// Gradient-descent waypoint on a distance field.
function waypoint(field, u) {
  const [tx, ty] = tileOf(u.x, u.y);
  let best = null, bestScore = Infinity;
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const nx = tx + dx, ny = ty + dy;
    if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
    const ni = ny * W + nx;
    if (!PASS[ni] || !isFinite(field[ni])) continue;
    const px = nx * FP + FP / 2, py = ny * FP + FP / 2;
    // the straight drive to the waypoint must stay on passable tiles
    const steps = Math.max(1, Math.ceil(dist(u.x, u.y, px, py) / FP * 2));
    let ok = true;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (!passableXY(u.x + (px - u.x) * t, u.y + (py - u.y) * t)) { ok = false; break; }
    }
    if (!ok) continue;
    const score = field[ni] + 0.72 * dist(u.x, u.y, px, py) / FP + (CLEAR[ni] ? 0 : 0.35);
    if (score < bestScore) { bestScore = score; best = [px, py]; }
  }
  return best;
}

// Would a direct shell plausibly reach the target? (walls, ruins, deep forest, ridge lip)
function shellClear(u, c) {
  const dTiles = dist(u.x, u.y, c.x, c.y) / FP;
  const steps = Math.max(2, Math.ceil(dTiles * 2));
  const [utx, uty] = tileOf(u.x, u.y), [ctx, cty] = tileOf(c.x, c.y);
  const h0 = groundH(utx, uty) + 5, h1 = groundH(ctx, cty) + 3;
  let forestTiles = 0, lastTile = -1;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = u.x + (c.x - u.x) * t, y = u.y + (c.y - u.y) * t;
    const [tx, ty] = tileOf(x, y), idx = ty * W + tx, cls = M.terrain[idx];
    if (cls === 6 || cls === 8) return false;                    // ruin / building wall
    if (cls === 1 && idx !== lastTile) { forestTiles++; if (forestTiles >= 4) return false; }
    if (groundH(tx, ty) > h0 + (h1 - h0) * t + 3 && cls !== 1) return false; // ridge lip
    lastTile = idx;
  }
  return true;
}

function laneBlockedByAlly(u, c, allies) {
  const vx = c.x - u.x, vy = c.y - u.y, len2 = vx * vx + vy * vy;
  if (!len2) return false;
  for (const a of allies) {
    if (a.id === u.id || !a.alive || a.kind === "drone") continue;
    const t = ((a.x - u.x) * vx + (a.y - u.y) * vy) / len2;
    if (t < 0.08 || t > 0.92) continue;
    const px = u.x + vx * t, py = u.y + vy * t;
    if (dist(a.x, a.y, px, py) < 0.95 * FP) return true;
  }
  return false;
}

function predicted(c, shellSpeed, fromX, fromY) {
  if (!shellSpeed || !c.speed) return [c.x, c.y];
  const tFly = dist(fromX, fromY, c.x, c.y) / shellSpeed;
  const rad = c.heading / FULL * 2 * Math.PI;
  return [Math.round(c.x + Math.cos(rad) * c.speed * tFly),
          Math.round(c.y + Math.sin(rad) * c.speed * tFly)];
}

const KIND_VALUE = { missile: 1.35, artillery: 1.3, mbt: 1.05, engineer: 0.9, apc: 0.8, scout: 0.7, drone: 0.45 };

globalThis.controller = {
  draft(h) {
    const d = h.draft;
    if (!d) return undefined;
    const cost = DRAFT.reduce((s, k) => s + (d.costs[k] ?? 99), 0);
    return cost <= d.budget && DRAFT.every(k => d.roster.includes(k)) ? DRAFT.slice() : undefined;
  },

  hello(h) {
    R = h.rules; M = h.map; SIDE = h.side; W = M.width; H = M.height;
    CENTRE_OPEN = R.centreOpensAt ?? 0;
    PASS = new Uint8Array(W * H); CLEAR = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) PASS[i] = (R.terrainSpeed[M.terrain[i]] ?? 0) > 0 ? 1 : 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!PASS[y * W + x]) continue;
      let ok = 1;
      for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || !PASS[ny * W + nx]) { ok = 0; break; }
      }
      CLEAR[y * W + x] = ok;
    }
    OWN_SPAWN = M.spawns[SIDE]; FOE_SPAWN = M.spawns[1 - SIDE];
    OBJ = (h.objectives || []).map(o => {
      const [tx, ty] = tileOf(o.x, o.y);
      const cx = W / 2 * FP, cy = H / 2 * FP;
      return { x: o.x, y: o.y, radius: o.radius, weight: o.weight,
               centre: dist(o.x, o.y, cx, cy) < 14 * FP,
               field: makeField(tx, ty) };
    });
    FIELDS = {
      home: makeField(OWN_SPAWN[0], OWN_SPAWN[1]),
      foe: makeField(FOE_SPAWN[0], FOE_SPAWN[1]),
    };
    memory = new Map(); unitState = new Map(); startTick = 0;
  },

  tick(o) {
    const tick = o.tick;
    if (!startTick) startTick = tick;
    const allies = o.units.filter(u => u.alive);
    const contacts = o.contacts || [];
    for (const c of contacts)
      memory.set(c.id, { x: c.x, y: c.y, kind: c.kind, hpFrac: c.hpFrac, tick, heading: c.heading, speed: c.speed });
    for (const [id, m] of memory) if (tick - m.tick > 400) memory.delete(id);

    const objectives = OBJ.map((ob, i) => ({ ...ob, idx: i, live: (o.objectives || [])[i] || {} }));
    const centre = objectives.find(ob => ob.centre);
    const flanks = objectives.filter(ob => !ob.centre);
    // home flank = flank closest (by path) to our spawn
    const homeFlank = flanks.slice().sort((a, b) =>
      fieldAt(a.field, OWN_SPAWN[0] * FP, OWN_SPAWN[1] * FP) -
      fieldAt(b.field, OWN_SPAWN[0] * FP, OWN_SPAWN[1] * FP))[0];
    const foeFlank = flanks.find(ob => ob !== homeFlank);
    const mainObj = centre || foeFlank || homeFlank || null;

    // squad centroid of ground armour, for focus-fire range judgement
    const armour = allies.filter(u => u.kind === "mbt" || u.kind === "apc");
    const cx = armour.length ? armour.reduce((s, u) => s + u.x, 0) / armour.length : OWN_SPAWN[0] * FP;
    const cy = armour.length ? armour.reduce((s, u) => s + u.y, 0) / armour.length : OWN_SPAWN[1] * FP;

    // ---- global focus target: valuable, wounded, reachable, contesting ----
    let focus = null, focusScore = -Infinity;
    for (const c of contacts) {
      if (c.kind === "drone" && !allies.some(u => (R.units[u.kind].gun || {}).antiAir || (R.units[u.kind].secondary || {}).antiAir)) continue;
      const dTiles = dist(cx, cy, c.x, c.y) / FP;
      let s = (KIND_VALUE[c.kind] || 0.8) * (1.9 - c.hpFrac / FP) * 10 - dTiles * 0.22;
      for (const ob of objectives)
        if (dist(c.x, c.y, ob.x, ob.y) < ob.radius) s += ob.weight * 2.5;
      if (s > focusScore) { focusScore = s; focus = c; }
    }
    const nearestFoe = (u, kinds) => {
      let best = null, bd = Infinity;
      for (const c of contacts) {
        if (kinds && !kinds.includes(c.kind)) continue;
        const d = dist(u.x, u.y, c.x, c.y);
        if (d < bd) { bd = d; best = c; }
      }
      return best ? { c: best, d: bd } : null;
    };
    const remembered = [...memory.values()].filter(m => tick - m.tick > 0 && tick - m.tick < 300)
      .sort((a, b) => (b.tick - a.tick))[0];

    const orders = [];
    let scoutIdx = 0;
    for (const u of o.units) {
      if (!u.alive) continue;
      const spec = R.units[u.kind], gun = spec.gun || {};
      let st = unitState.get(u.id);
      if (!st) { st = { blockedUntil: 0, dir: (u.id % 2) ? 1 : -1, mined: false, resupply: false }; unitState.set(u.id, st); }
      const order = { id: u.id };
      const hpFrac = u.hp / u.maxHp;
      const near = nearestFoe(u);
      const nearGround = nearestFoe(u, ["mbt", "apc", "scout", "artillery", "missile", "engineer"]);

      // ---------- choose a movement goal ----------
      let goal = null, field = null, goalRadius = 2 * FP, reverse = false, speedCap = 1, holdPos = false;
      const myObjDist = ob => ob ? fieldAt(ob.field, u.x, u.y) : Infinity;

      if (u.ammo === 0 && u.kind !== "scout" && u.kind !== "apc") st.resupply = true;
      if (st.resupply && u.ammo >= 8) st.resupply = false;

      if (u.kind === "drone") {
        // spotter: hover ahead of the armour towards the main objective / foe spawn,
        // staying away from anti-air hulls
        const anchor = mainObj || { x: FOE_SPAWN[0] * FP, y: FOE_SPAWN[1] * FP };
        const aa = nearestFoe(u, ["scout", "apc", "missile"]);
        if (aa && aa.d < 17 * FP) { goal = [u.x * 2 - aa.c.x, u.y * 2 - aa.c.y]; }
        else if (focus) { // keep the focus lit from a safe bearing
          const a = angleTo(focus.x, focus.y, cx, cy) / FULL * 2 * Math.PI;
          goal = [focus.x + Math.cos(a) * 24 * FP, focus.y + Math.sin(a) * 24 * FP];
        } else goal = [anchor.x, anchor.y];
        goalRadius = 4 * FP;
      } else if (st.resupply) {
        field = FIELDS.home; goal = [OWN_SPAWN[0] * FP + FP / 2, OWN_SPAWN[1] * FP + FP / 2];
        goalRadius = 2.2 * FP; holdPos = dist(u.x, u.y, goal[0], goal[1]) < 2.6 * FP;
      } else if (u.kind === "scout" || u.kind === "apc" || u.kind === "engineer") {
        const first = scoutIdx++ === 0;
        const threat = nearGround && nearGround.d < 19 * FP && ["mbt", "missile"].includes(nearGround.c.kind);
        if (threat && hpFrac < 0.75) {
          goal = [cx, cy]; field = mainObj ? mainObj.field : null; // fall back on the armour
        } else if (first && homeFlank && !(homeFlank.live.owner === SIDE && homeFlank.live.state === "held" && tick > 2400 && focus)) {
          field = homeFlank.field; goal = [homeFlank.x, homeFlank.y]; goalRadius = homeFlank.radius * 0.55;
          holdPos = dist(u.x, u.y, goal[0], goal[1]) < homeFlank.radius * 0.7;
          if (u.kind === "engineer" && holdPos && !st.mined && (u.charges || {}).mine > 0 && tick > 200) {
            order.ability = "mine"; st.mined = true;
          }
        } else if (mainObj) {
          field = mainObj.field; goal = [mainObj.x, mainObj.y]; goalRadius = mainObj.radius * 0.7;
          holdPos = dist(u.x, u.y, goal[0], goal[1]) < mainObj.radius * 0.8;
        }
        // keep a scout out of MBT cannon range while it shoots soft targets
        if (u.kind === "scout" && near && near.c.kind === "mbt" && near.d < 15 * FP && !holdPos) {
          goal = [u.x + (u.x - near.c.x), u.y + (u.y - near.c.y)]; field = null;
        }
      } else if (u.kind === "artillery" || u.kind === "missile") {
        const danger = nearGround && nearGround.d < 13 * FP;
        if (danger) { goal = [u.x * 2 - nearGround.c.x, u.y * 2 - nearGround.c.y]; }
        else if (homeFlank) {
          field = homeFlank.field; goal = [homeFlank.x, homeFlank.y]; goalRadius = homeFlank.radius * 0.6;
          holdPos = dist(u.x, u.y, goal[0], goal[1]) < homeFlank.radius * 0.85;
        } else { holdPos = true; }
        if (u.kind === "missile" && focus && dist(u.x, u.y, focus.x, focus.y) > 38 * FP && mainObj) {
          field = mainObj.field; goal = [mainObj.x, mainObj.y]; goalRadius = 12 * FP; holdPos = false;
        }
      } else { // mbt and anything else armoured
        const wounded = hpFrac < 0.22 && focus && focus.hpFrac > FP * 0.3 && near && near.d < 30 * FP;
        if (wounded) {
          field = FIELDS.home; goal = [OWN_SPAWN[0] * FP, OWN_SPAWN[1] * FP]; goalRadius = 3 * FP;
          reverse = near && Math.abs(angDiff(u.heading, angleTo(u.x, u.y, near.c.x, near.c.y))) < 700;
        } else if (focus && dist(u.x, u.y, focus.x, focus.y) > (gun.maxRange || 30 * FP) + 4 * FP
                   && tick > CENTRE_OPEN && (!mainObj || dist(focus.x, focus.y, mainObj.x, mainObj.y) > mainObj.radius * 1.6)) {
          goal = [focus.x, focus.y]; goalRadius = (gun.maxRange || 30 * FP) * 0.8; // close to shooting range
        } else if (mainObj) {
          field = mainObj.field; goal = [mainObj.x, mainObj.y];
          const inside = dist(u.x, u.y, goal[0], goal[1]) < mainObj.radius * 0.75;
          if (mainObj.centre && tick < CENTRE_OPEN - 60 && inside) {
            // wait at the edge until the centre opens: back off to the rim
            const a = angleTo(mainObj.x, mainObj.y, u.x, u.y) / FULL * 2 * Math.PI;
            goal = [mainObj.x + Math.cos(a) * mainObj.radius * 1.25, mainObj.y + Math.sin(a) * mainObj.radius * 1.25];
            field = null; goalRadius = 1.5 * FP;
          } else {
            goalRadius = mainObj.radius * 0.6;
            holdPos = inside && tick >= CENTRE_OPEN - 40;
          }
        } else if (remembered) { goal = [remembered.x, remembered.y]; goalRadius = 8 * FP; }
        else { field = FIELDS.foe; goal = [FOE_SPAWN[0] * FP, FOE_SPAWN[1] * FP]; goalRadius = 10 * FP; }
      }

      // late game: if well behind on points, abandon caution and hunt the foe flank
      const myScore = o.score ? o.score[SIDE] : 0, foeScore = o.score ? o.score[1 - SIDE] : 0;
      if (tick > 3400 && foeScore - myScore > 600 && foeFlank && u.kind === "mbt") {
        field = foeFlank.field; goal = [foeFlank.x, foeFlank.y]; goalRadius = foeFlank.radius * 0.6; holdPos = false;
      }

      // ---------- artillery dodge ----------
      let dodging = false;
      for (const inc of o.incoming || []) {
        if (dist(u.x, u.y, inc.x, inc.y) < 4.6 * FP && u.kind !== "drone") {
          const a = angleTo(inc.x, inc.y, u.x, u.y);
          const perp = (a + (u.id % 2 ? 1024 : -1024)) / FULL * 2 * Math.PI;
          goal = [u.x + Math.cos(perp) * 9 * FP, u.y + Math.sin(perp) * 9 * FP];
          field = null; holdPos = false; reverse = false; dodging = true; speedCap = 1;
          break;
        }
      }

      // ---------- combat: pick this unit's target ----------
      let target = null;
      if (u.kind === "scout" || u.kind === "apc") {
        const soft = nearestFoe(u, ["drone", "scout", "artillery", "missile", "engineer", "apc"]);
        target = (soft && soft.d < (gun.maxRange || 0) + 6 * FP) ? soft.c : (focus && focus.kind !== "drone" || gun.antiAir ? focus : null);
      } else if (u.kind === "mbt") {
        target = focus && focus.kind !== "drone" ? focus : (nearGround ? nearGround.c : null);
      } else if (u.kind === "missile" || u.kind === "artillery") {
        target = focus;
      } else if (u.kind === "engineer") {
        target = near && near.d < 9 * FP ? near.c : null;
      }
      const tDist = target ? dist(u.x, u.y, target.x, target.y) : Infinity;
      const inRange = target && gun.maxRange && tDist <= gun.maxRange * 0.99 && tDist >= (gun.minRange || 0);
      const clear = target && gun.mode === "direct" ? shellClear(u, target) : true;
      const laneClear = target ? !laneBlockedByAlly(u, target, allies) : true;
      const readyToShoot = target && inRange && clear && laneClear && u.reload <= 16 && gun.mode === "direct";

      // ---------- movement orders ----------
      const wantFace = target && tDist < (gun.maxRange || 20 * FP) + 8 * FP
        ? angleTo(u.x, u.y, target.x, target.y) : null;

      if (u.blocked && o.canMove && !dodging) st.blockedUntil = Math.max(st.blockedUntil, tick + 14);

      if (!o.canMove) {
        // startup window: movement orders are refused, send none
      } else if (tick < st.blockedUntil && u.kind !== "drone") {
        order.throttle = -FP; order.steer = st.dir * FP;
      } else if (readyToShoot && !dodging) {
        // brake to a halt and square the hull to the threat: no dispersion, front armour
        order.throttle = 0;
        const d = wantFace !== null ? angDiff(u.heading, wantFace) : 0;
        order.steer = u.reload === 0 ? 0 : clamp(Math.round(d / spec.turnRate * FP), -FP, FP);
        if (Math.abs(d) > 900) order.throttle = Math.round(FP * 0.25); // still turning onto it
      } else if (holdPos && !dodging) {
        order.throttle = 0;
        const face = wantFace !== null ? wantFace : angleTo(u.x, u.y, FOE_SPAWN[0] * FP, FOE_SPAWN[1] * FP);
        const d = angDiff(u.heading, face);
        order.steer = Math.abs(d) < 60 ? 0 : clamp(Math.round(d / spec.turnRate * FP), -FP, FP);
      } else if (goal) {
        let wp = goal;
        if (field && u.kind !== "drone") {
          const w = waypoint(field, u);
          if (w && dist(u.x, u.y, goal[0], goal[1]) > goalRadius) wp = w;
        }
        const goalDist = dist(u.x, u.y, goal[0], goal[1]);
        let want = angleTo(u.x, u.y, wp[0], wp[1]);
        if (u.kind !== "drone") {
          // fan around impassable tiles (buildings included) when driving direct
          const offsets = [0, 256, -256, 512, -512, 768, -768, 1024, -1024];
          for (const off of offsets) {
            const a = (want + off) & (FULL - 1), rad = a / FULL * 2 * Math.PI;
            if (passableXY(u.x + Math.cos(rad) * 1.3 * FP, u.y + Math.sin(rad) * 1.3 * FP)
                && passableXY(u.x + Math.cos(rad) * 2.4 * FP, u.y + Math.sin(rad) * 2.4 * FP)) { want = a; break; }
          }
          // separation: don't ram a friendly hull ahead
          for (const a of allies) {
            if (a.id === u.id || a.kind === "drone") continue;
            const d = dist(u.x, u.y, a.x, a.y);
            if (d < 2.3 * FP && Math.abs(angDiff(want, angleTo(u.x, u.y, a.x, a.y))) < 450)
              want = (want + (u.id < a.id ? 420 : -420)) & (FULL - 1);
          }
        }
        if (reverse) {
          const d = angDiff(u.heading, (want + FULL / 2) & (FULL - 1));
          order.steer = clamp(Math.round(d / spec.turnRate * FP), -FP, FP);
          order.throttle = Math.abs(d) > 600 ? 0 : -FP;
        } else {
          const d = angDiff(u.heading, want);
          order.steer = clamp(Math.round(d / spec.turnRate * FP), -FP, FP);
          let thr = Math.abs(d) > 750 ? 0.15 : Math.abs(d) > 380 ? 0.55 : 1;
          if (goalDist < goalRadius) thr = 0;
          else if (goalDist < goalRadius + 2 * FP) thr = Math.min(thr, 0.4);
          order.throttle = Math.round(FP * thr * speedCap);
        }
      }

      // engineer smoke when hurt and exposed
      if (u.kind === "engineer" && (u.charges || {}).smoke > 0 && near && near.d < 16 * FP && hpFrac < 0.6 && tick - (st.smokeTick || -999) > 400) {
        order.ability = "smoke"; st.smokeTick = tick;
      }

      // ---------- weapons ----------
      if (target && u.kind === "missile") {
        order.target = target.id;
        order.aimAt = [target.x, target.y];
        const lockNeed = gun.lockTicks || 50;
        if (u.reload === 0 && u.ammo !== 0 && u.lockTarget === target.id && u.lockTicks >= lockNeed
            && tDist >= (gun.minRange || 0) && tDist <= gun.maxRange) order.fire = true;
      } else if (target && u.kind === "artillery") {
        if (u.reload === 0 && u.ammo !== 0 && tDist >= gun.minRange && tDist <= gun.maxRange) {
          const flight = 40 + tDist / FP * 1; // ~2s + 0.05s/tile, in ticks
          const rad = target.heading / FULL * 2 * Math.PI;
          order.fire = [Math.round(target.x + Math.cos(rad) * target.speed * flight * 0.8),
                        Math.round(target.y + Math.sin(rad) * target.speed * flight * 0.8)];
        }
        if (spec.secondary && near && near.d <= spec.secondary.maxRange && u.reload2 === 0) {
          order.aimAt = [near.c.x, near.c.y]; order.fire = true;
        }
      } else if (target && gun.mode === "direct") {
        const aim = predicted(target, gun.shellSpeed, u.x, u.y);
        order.aimAt = aim;
        const aimErr = Math.abs(angDiff(u.turret, angleTo(u.x, u.y, aim[0], aim[1])));
        const slowEnough = Math.abs(u.speed) <= spec.maxSpeed * 0.14 || tDist < 6 * FP;
        const tol = Math.max(7, (gun.aimTolerance || 20) * 0.85);
        if (u.reload === 0 && u.ammo !== 0 && inRange && clear && laneClear && aimErr <= tol && slowEnough)
          order.fire = true;
        // secondary MG (anti-air) on hulls that carry one
        if (spec.secondary && u.reload2 === 0) {
          const air = nearestFoe(u, ["drone"]);
          if (air && air.d <= spec.secondary.maxRange) order.fire = true;
        }
      } else if (target && spec.secondary) { // engineer MG fires along the hull
        if (u.reload2 === 0 && tDist <= spec.secondary.maxRange
            && Math.abs(angDiff(u.heading, angleTo(u.x, u.y, target.x, target.y))) < 160)
          order.fire = true;
      }

      orders.push(order);
    }
    return { units: orders };
  },
};
