// blogsh — the shell engine. Commands, man pages, completion. Pure-ish logic:
// commands emit React nodes through the ctx provided by the Terminal component.
import React from "react";
import { POSTS, postByFile } from "./posts";
import { PROJECTS, TOPICS, ABOUT, ASCII_FACE, projectByDir } from "./site";
import { renderMarkdown } from "./markdown";

// ---------- styled span helpers ----------
export const B = ({ children }: { children: React.ReactNode }) => <span className="tg-bright">{children}</span>;
export const D = ({ children }: { children: React.ReactNode }) => <span className="tg-dim">{children}</span>;
export const A = ({ children }: { children: React.ReactNode }) => <span className="tg-amber">{children}</span>;
export const W = ({ children }: { children: React.ReactNode }) => <span className="tg-white">{children}</span>;
export const R = ({ children }: { children: React.ReactNode }) => <span className="tg-red">{children}</span>;
export const BLU = ({ children }: { children: React.ReactNode }) => <span className="tg-blue">{children}</span>;
export const CYA = ({ children }: { children: React.ReactNode }) => <span className="tg-cyan">{children}</span>;
export const DIR = ({ children }: { children: React.ReactNode }) => <span className="tg-dir">{children}</span>;

// ---------- path model ----------
export interface Cwd {
  scope: "home" | "posts" | "projects" | "topics" | "topic";
  topic?: string;
}

export interface Settings {
  theme: "green" | "amber" | "mono";
  scanlines: boolean;
  sound: boolean;
}

export interface ShellCtx {
  cwd: Cwd;
  settings: Settings;
  history: string[];
  sessionStart: number;
  win: { w: number; h: number };
  out: (...nodes: React.ReactNode[]) => void;
  outText: (lines: string[], cls?: string) => void;
  animate: (nodes: React.ReactNode[], perLineMs?: number) => void;
  clear: () => void;
  setCwd: (cwd: Cwd) => void;
  setTheme: (t: Settings["theme"]) => void;
  setScanlines: (on: boolean) => void;
  setSound: (on: boolean) => void;
  startMail: (addr: string | null) => void;
  err: (...nodes: React.ReactNode[]) => void;
}

export function pathString(cwd: Cwd): string {
  switch (cwd.scope) {
    case "home": return "~";
    case "posts": return "~/posts";
    case "projects": return "~/projects";
    case "topics": return "~/topics";
    case "topic": return `~/topics/${cwd.topic}`;
  }
}

// ---------- file model helpers ----------
interface FileEntry { name: string; sizeKB: string; date: string; kind: "md" | "dir"; meta?: string }

function postsEntries(scope: Cwd): FileEntry[] {
  let list = POSTS;
  if (scope.scope === "topic" && scope.topic) list = POSTS.filter((p) => p.tags.includes(scope.topic!));
  return list.map((p) => ({
    name: p.file,
    sizeKB: ((p.md.length + 320) / 1024).toFixed(1) + "K",
    date: fmtDate(p.date),
    kind: "md" as const,
    meta: p.title,
  }));
}

function fmtDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  return `${months[parseInt(m, 10) - 1]} ${d} ${y}`;
}

function topicEntries(): FileEntry[] {
  const counts = new Map<string, number>();
  for (const p of POSTS) for (const t of p.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return TOPICS.map((t) => ({
    name: t.name + "/",
    sizeKB: "-",
    date: fmtDate(POSTS[0].date),
    kind: "dir" as const,
    meta: `${t.desc} — ${counts.get(t.name) ?? 0} post(s)`,
  }));
}

function projectEntries(): FileEntry[] {
  return PROJECTS.map((pr) => ({
    name: pr.dir + "/",
    sizeKB: "-",
    date: fmtDate("2025-11-20"),
    kind: "dir" as const,
    meta: pr.desc,
  }));
}

// ---------- ls ----------
function lsCommand(args: string[], ctx: ShellCtx) {
  const long = args.includes("-l") || args.includes("-la") || args.includes("-al");
  const target = args.find((a) => !a.startsWith("-"));
  let entries: FileEntry[] = [];
  let header = "";

  if (!target) {
    switch (ctx.cwd.scope) {
      case "home":
        header = "~/";
        entries = [
          { name: "topics/", sizeKB: "-", date: fmtDate(POSTS[0].date), kind: "dir", meta: "tags as directories" },
          { name: "projects/", sizeKB: "-", date: fmtDate("2025-11-20"), kind: "dir", meta: PROJECTS.map((p) => p.dir).join(", ") },
          { name: "posts/", sizeKB: "-", date: fmtDate(POSTS[0].date), kind: "dir", meta: `${POSTS.length} posts` },
          { name: "about.md", sizeKB: "1.2K", date: fmtDate("2025-09-01"), kind: "md", meta: "who is vector" },
        ];
        break;
      case "posts":
        header = "~/posts/";
        entries = postsEntries(ctx.cwd);
        break;
      case "projects":
        header = "~/projects/";
        entries = projectEntries();
        break;
      case "topics":
        header = "~/topics/";
        entries = topicEntries();
        break;
      case "topic":
        header = pathString(ctx.cwd) + "/";
        entries = [{ name: "..", sizeKB: "-", date: "-", kind: "dir", meta: "up one level" }, ...postsEntries(ctx.cwd)];
        break;
    }
  } else if (target === ".." && ctx.cwd.scope === "topic") {
    ctx.setCwd({ scope: "topics" });
    return;
  } else if (target === "topics" || target === "~/topics") {
    header = "~/topics/";
    entries = topicEntries();
  } else if (target === "posts" || target === "~/posts") {
    header = "~/posts/";
    entries = postsEntries(ctx.cwd);
  } else if (target === "projects" || target === "~/projects") {
    header = "~/projects/";
    entries = projectEntries();
  } else if (target.startsWith("topics/")) {
    const t = target.slice("topics/".length).replace(/\/$/, "");
    if (!TOPICS.some((x) => x.name === t)) {
      ctx.err(<><R>ls:</R> {target}: no such topic (try <A>ls topics</A>)</>);
      return;
    }
    header = `~/topics/${t}/`;
    entries = postsEntries({ scope: "topic", topic: t });
  } else if (target.startsWith("projects/")) {
    const d = target.slice("projects/".length).replace(/\/$/, "");
    const pr = projectByDir(d);
    if (!pr) {
      ctx.err(<><R>ls:</R> {target}: no such project</>);
      return;
    }
    header = `~/projects/${d}/`;
    entries = [{ name: "README.md", sizeKB: "0.9K", date: fmtDate("2025-11-20"), kind: "md", meta: pr.name + " — " + pr.desc }];
  } else if (target === "about.md") {
    header = "~/";
    entries = [{ name: "about.md", sizeKB: "1.2K", date: fmtDate("2025-09-01"), kind: "md", meta: "who is vector" }];
  } else {
    ctx.err(<><R>ls:</R> {target}: no such file or directory</>);
    return;
  }

  ctx.out(<><D>{header}</D></>);
  if (entries.length === 0) {
    ctx.out(<D>(nothing here yet)</D>);
    return;
  }
  if (!long) {
    const line = entries.map((e) =>
      e.kind === "dir"
        ? <DIR key={e.name}>{e.name}</DIR>
        : <B key={e.name}>{e.name}</B>
    );
    const spaced: React.ReactNode[] = [];
    line.forEach((n, i) => { if (i > 0) spaced.push("  "); spaced.push(n); });
    ctx.out(<span>{spaced}</span>);
  } else {
    for (const e of entries) {
      ctx.out(
        <span className="ls-long">
          <D>{"rw-r--r--  "}</D>
          <D>{"vector  "}</D>
          <span className="tg-amber">{e.sizeKB.padEnd(6)}</span>
          <D>{e.date.padEnd(11)}</D>
          {e.kind === "dir" ? <DIR>{e.name}</DIR> : <B>{e.name}</B>}
          {e.meta ? <D>{"   " + e.meta}</D> : null}
        </span>
      );
    }
  }
  if (ctx.cwd.scope === "home") {
    ctx.out(<D>{"(try: ls posts · ls projects · ls topics · or -l for the long story)"}</D>);
  }
}

// ---------- cat ----------
function aboutMarkdown(): string {
  const lines = ABOUT.lines.map(([k, v]) => `- **${k}:** ${v}`);
  const stats = ABOUT.stats.map(([k, v]) => `- ${k}: ${v}`);
  return [
    "# about vector",
    "",
    ...lines,
    "",
    "## stats",
    "",
    ...stats,
    "",
    `> contact: mail ${ABOUT.contact}`,
  ].join("\n");
}

function catCommand(args: string[], ctx: ShellCtx) {
  const arg = args[0];
  if (!arg) {
    ctx.err(<><R>cat:</R> what shall I read? try <A>ls</A> first.</>);
    return;
  }
  const clean = arg.replace(/^~\/?/, "").replace(/\.md$/, "");
  const base = clean.split("/").pop()!;

  const post = postByFile(base);
  if (post) {
    ctx.out(<D>{`==> ~/posts/${post.file} <==`}</D>);
    ctx.out(
      <div className="post-head">
        <div className="post-title">{post.title}</div>
        <div className="post-meta">
          {fmtDate(post.date)} · {post.tags.map((t) => <span key={t} className="tg-blue">{t}</span>).reduce<React.ReactNode[]>((acc, t, i) => (i === 0 ? [t] : [...acc, ", ", t]), [])} · {post.minutes} min read
        </div>
      </div>
    );
    ctx.out(<div className="md">{renderMarkdown(post.md)}</div>);
    ctx.out(
      <D>
        {`« more like this: cd ${post.tags[0]} · home: cd »`}
      </D>
    );
    return;
  }

  if (base === "about") {
    ctx.out(<D>{`==> ~/about.md <==`}</D>);
    ctx.out(<div className="md">{renderMarkdown(aboutMarkdown())}</div>);
    ctx.out(<D>« the short version: whoami »</D>);
    return;
  }

  const prReadme = clean.match(/^projects\/([^/]+)\/README$/);
  if (prReadme) {
    const pr = projectByDir(prReadme[1]);
    if (pr) {
      ctx.out(<D>{`==> ~/projects/${pr.dir}/README.md <==`}</D>);
      ctx.out(
        <div className="post-head">
          <div className="post-title">{pr.name}</div>
          <div className="post-meta">{pr.desc} · {pr.stack.join(", ")}</div>
        </div>
      );
      const readmeBody = pr.readme.replace(/^# [^\n]+\n+/, "");
      ctx.out(<div className="md">{renderMarkdown(readmeBody)}</div>);
      ctx.out(<D>« status: {pr.status} »</D>);
      return;
    }
  }

  const prDir = clean.match(/^projects\/([^/]+)$/);
  if (prDir && projectByDir(prDir[1])) {
    ctx.err(<><R>cat:</R> {arg}: is a directory — try <A>{`cat ${arg}/README.md`}</A></>);
    return;
  }

  // did you mean
  const all = [...POSTS.map((p) => p.file), "about.md", "projects/crt-sim/README.md", "projects/ghostkeys/README.md", "projects/blinkenlights/README.md"];
  const guess = closest(arg, all);
  ctx.err(
    <>
      <R>cat:</R> {arg}: no such file{guess ? <> (did you mean <A>{guess}</A>?)</> : <> (try <A>ls</A>)</>}
    </>
  );
}

// ---------- cd ----------
function cdCommand(args: string[], ctx: ShellCtx) {
  const arg = args[0];
  if (!arg || arg === "~" || arg === "/") {
    ctx.setCwd({ scope: "home" });
    ctx.out(<D>~ — type `ls`, or `cd topics` to wander.</D>);
    return;
  }
  if (arg === "..") {
    if (ctx.cwd.scope === "topic") ctx.setCwd({ scope: "topics" });
    else ctx.setCwd({ scope: "home" });
    return;
  }
  if (arg === "topics") { ctx.setCwd({ scope: "topics" }); ctx.out(<D>~/topics — tag directories. `ls` them.</D>); return; }
  if (arg === "posts") { ctx.setCwd({ scope: "posts" }); ctx.out(<D>~/posts — all {POSTS.length} posts, unfiltered.</D>); return; }
  if (arg === "projects") { ctx.setCwd({ scope: "projects" }); ctx.out(<D>~/projects — {PROJECTS.length} of them. `ls` to browse.</D>); return; }
  if (arg.startsWith("topics/")) {
    const t = arg.slice("topics/".length).replace(/\/$/, "");
    return cdInto(t, ctx);
  }
  cdInto(arg, ctx);
}

function cdInto(name: string, ctx: ShellCtx) {
  const t = TOPICS.find((x) => x.name === name);
  if (t) {
    ctx.setCwd({ scope: "topic", topic: t.name });
    const posts = POSTS.filter((p) => p.tags.includes(t.name));
    ctx.out(<><D>~/topics/{t.name} — {t.desc}</D></>);
    ctx.out(<D>{`${posts.length} post(s) with the '${t.name}' tag. type \`ls\`.`}</D>);
    return;
  }
  const pr = projectByDir(name);
  if (pr) {
    ctx.out(<D>projects are read with cat, not cd:  cat projects/{pr.dir}/README.md</D>);
    return;
  }
  ctx.err(
    <>
      <R>cd:</R> no such topic: {name}{" "}
      <D>(topics: {TOPICS.map((t) => t.name).join(", ")})</D>
    </>
  );
}

// ---------- whoami ----------
function whoamiCommand(_args: string[], ctx: ShellCtx) {
  ctx.out(
    <div className="whoami">
      <pre className="whoami-face">{ASCII_FACE.join("\n")}</pre>
      <div className="whoami-body">
        {ABOUT.lines.map(([k, v]) => (
          <div key={k} className="whoami-line">
            <span className="tg-dim">{(k + ":").padEnd(16)}</span>
            <span>{v}</span>
          </div>
        ))}
        <div className="whoami-gap" />
        {ABOUT.stats.map(([k, v]) => (
          <div key={k} className="whoami-line">
            <span className="tg-dim">{(k + ":").padEnd(16)}</span>
            <span className="tg-amber">{v}</span>
          </div>
        ))}
        <div className="whoami-gap" />
        <div className="whoami-line"><span className="tg-dim">{"contact:".padEnd(16)}</span><B>{ABOUT.contact}</B></div>
        <div className="whoami-line"><span className="tg-dim">{"pgp:".padEnd(16)}</span><D>{ABOUT.pgp}</D></div>
        <div className="whoami-gap" />
        <div className="tg-dim">« full dossier: cat about.md · hire/poke: mail {ABOUT.handle}@{ABOUT.host}.blog »</div>
      </div>
    </div>
  );
}

// ---------- neofetch ----------
function neofetchCommand(_args: string[], ctx: ShellCtx) {
  const up = Math.max(1, Math.floor((Date.now() - ctx.sessionStart) / 1000));
  const logo = [
    "  ▄▄▄▄▄▄▄▄▄▄▄▄▄▄  ",
    " █ ▄▄▄▄▄▄▄▄▄▄▄▄ █ ",
    " █ ▢▢▢▢▢▢▢▢▢▢▢ █ ",
    " █ ▁▁▁▁▁▁▁▁▁▁▁ █ ",
    " █▄▄▄▄▄▄▄▄▄▄▄▄▄▄█ ",
    "  ▔▔▔▔▔▔▔▔▔▔▔▔▔  ",
    "   ▄▄▄▄▄▄▄▄▄▄▄    ",
  ];
  const info = [
    <><B>buncai</B></>,
    <D>{"──────────────────────"}</D>,
    <><D>OS:</D> BuncaiOS 1.0 (tty1)</>,
    <><D>Host:</D> buncai.pages.dev</>,
    <><D>Kernel:</D> markdown-3.14.0-blogsh</>,
    <><D>Shell:</D> blogsh 1.0</>,
    <><D>Theme:</D> {ctx.settings.theme} phosphor</>,
    <><D>Sound:</D> {ctx.settings.sound ? "on (ghostkeys)" : "off (opt-in)"}</>,
    <><D>Scanlines:</D> {ctx.settings.scanlines ? "on" : "off"}</>,
    <><D>Uptime:</D> {up}s of your life, well spent</>,
    <><D>Posts:</D> {POSTS.length} · <D>Projects:</D> {PROJECTS.length}</>,
    <><D>Memory:</D> 640K (all free, all glowing)</>,
    <><D>Mouse:</D> not found. it is fine. we are fine.</>,
  ];
  const rows = Math.max(logo.length, info.length);
  const logoW = Math.max(...logo.map((l) => l.length)) + 2;
  const out: React.ReactNode[] = [];
  for (let i = 0; i < rows; i++) {
    out.push(
      <span key={i} className="neofetch-row">
        <span className="neofetch-logo">{(logo[i] ?? "").padEnd(logoW)}</span>
        {info[i] ?? ""}
      </span>
    );
  }
  ctx.out(...out);
}

// ---------- tree ----------
function treeCommand(_args: string[], ctx: ShellCtx) {
  const lines: React.ReactNode[] = [];
  const push = (depth: number, node: React.ReactNode) =>
    lines.push(<span className="tree-line">{(depth === 0 ? "" : "│  ".repeat(depth - 1) + "├─ ") + ""}{node}</span>);

  push(0, <B>~</B>);
  push(1, <><B>about.md</B><D>   -- who is vector</D></>);
  push(1, <DIR>{"posts/"}</DIR>);
  for (const p of POSTS) push(2, <><B>{p.file}</B></>);
  push(1, <DIR>{"projects/"}</DIR>);
  for (const pr of PROJECTS) push(2, <>{pr.dir}/<D>  -- {pr.desc}</D></>);
  push(1, <DIR>{"topics/"}</DIR>);
  for (const t of TOPICS) {
    const n = POSTS.filter((p) => p.tags.includes(t.name)).length;
    push(2, <>{t.name}/<D>  -- {t.desc} ({n})</D></>);
  }
  ctx.out(...lines);
  ctx.out(<D>6 files, 3 project dirs, 6 topics. everything is a file.</D>);
}

// ---------- cowsay ----------
function cowsayCommand(args: string[], ctx: ShellCtx) {
  const msg = args.join(" ") || "moo. what did you expect from a blog?";
  const top = " " + "_".repeat(msg.length + 2);
  const bot = " " + "-".repeat(msg.length + 2);
  ctx.out(
    <pre className="cowsay">{[
      top,
      `< ${msg} >`,
      bot,
      "        \\   ^__^",
      "         \\  (oo)\\_______",
      "            (__)\\       )\\/\\",
      "                ||----w |",
      "                ||     ||",
    ].join("\n")}</pre>
  );
}

// ---------- mail ----------
function mailCommand(args: string[], ctx: ShellCtx) {
  const addr = args[0] ?? null;
  if (addr && !/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(addr)) {
    ctx.err(<><R>mail:</R> '{addr}' does not look like an address. usage: mail you@example.com</>);
    return;
  }
  ctx.startMail(addr);
}

// ---------- theme / scanlines / sound ----------
function themeCommand(args: string[], ctx: ShellCtx) {
  const t = args[0] as Settings["theme"] | undefined;
  if (!t) {
    ctx.out(<><D>current theme:</D> <B>{ctx.settings.theme}</B><D> — options: green (p1 phosphor) · amber (p3, warmer) · mono (paper white)</D></>);
    return;
  }
  if (t !== "green" && t !== "amber" && t !== "mono") {
    ctx.err(<><R>theme:</R> unknown phosphor '{t}'. try: green · amber · mono</>);
    return;
  }
  ctx.setTheme(t);
  ctx.out(<><D>phosphor swapped to </D><B>{t}</B><D>. the hardware hums a little differently now.</D></>);
}

function scanlinesCommand(args: string[], ctx: ShellCtx) {
  const arg = args[0];
  const on = arg ? arg === "on" || arg === "true" : !ctx.settings.scanlines;
  ctx.setScanlines(on);
  ctx.out(<D>CRT scanline overlay: {on ? <B>on</B> : <B>off</B>}{on ? " — mind the refresh rate." : ""}</D>);
}

function soundCommand(args: string[], ctx: ShellCtx) {
  const arg = args[0];
  const on = arg ? arg === "on" || arg === "true" : !ctx.settings.sound;
  ctx.setSound(on);
  ctx.out(<D>ghostkeys keypress sound: {on ? <B>on</B> : <B>off</B>}{on ? " — that click is synthesized. no samples were harmed." : ""}</D>);
}

// ---------- misc ----------
function historyCommand(_args: string[], ctx: ShellCtx) {
  if (ctx.history.length === 0) { ctx.out(<D>(empty — you are new here)</D>); return; }
  ctx.history.forEach((h, i) => {
    ctx.out(<span><D>{String(i + 1).padStart(4)}</D>  {h}</span>);
  });
}

function dateCommand(_args: string[], ctx: ShellCtx) {
  const now = new Date();
  ctx.out(now.toString());
  ctx.out(<D>(outside this terminal, weather may exist. cannot confirm.)</D>);
}

function echoCommand(args: string[], ctx: ShellCtx) {
  ctx.out(args.join(" ") || "");
}

function helpCommand(args: string[], ctx: ShellCtx) {
  const target = args[0]?.replace(/\(1\)$/, "");
  const page = target ? MAN_PAGES[target] : null;
  if (target && !page) {
    const guess = closest(target, Object.keys(MAN_PAGES));
    ctx.err(<><R>help:</R> no manual entry for '{target}'{guess ? <> — did you mean <A>{guess}</A>?</> : null}</>);
    return;
  }
  const lines = (page ?? FULL_HELP).trimEnd().split("\n");
  // man-page style scroll: one line at a time, skippable with Enter
  ctx.animate(
    lines.map((l, i) => <div key={i} className={"man-line" + (isManHeader(l) ? " man-h" : "")}>{l || " "}</div>),
    24
  );
}

function isManHeader(l: string): boolean {
  const t = l.trim();
  return /^[A-Z][A-Z ]{2,}$/.test(t);
}

// ---------- easter eggs ----------
function sudoCommand(_args: string[], ctx: ShellCtx) {
  ctx.err(<><R>vector is not in the sudoers file.</R> <D>This incident will be reported to /dev/null.</D></>);
}
function rmCommand(args: string[], ctx: ShellCtx) {
  if (args.join(" ").includes("-rf /")) {
    ctx.out(<D>deleting the blog.......... </D>);
    ctx.out(<D>just kidding. this filesystem is the blog. try `clear` if you want a clean screen.</D>);
  } else {
    ctx.err(<><R>rm:</R> refusing to remove: every file here is a feeling.</>);
  }
}
function exitCommand(_args: string[], ctx: ShellCtx) {
  ctx.out(<D>logout — there is no escape from a good blog.</D>);
  ctx.out(<D>(closing the tab works. we will pretend it was ctrl+d.)</D>);
}
function editorCommand(_args: string[], ctx: ShellCtx) {
  ctx.out(<D>we do not open editors here. we are already inside one. (opinions.md is read-only.)</D>);
}
function pingCommand(_args: string[], ctx: ShellCtx) {
  ctx.out(<D>PONG — latency: one photon.</D>);
}
function topCommand(_args: string[], ctx: ShellCtx) {
  ctx.out(<D>top: everything running is this page. load average: 0.06 (it is mostly text)</D>);
}
function unameCommand(_args: string[], ctx: ShellCtx) {
  ctx.out("BuncaiOS buncai 1.0-blogsh #1 tty1 MONO");
}
function openCommand(args: string[], ctx: ShellCtx) {
  ctx.out(<D>open: aliased to cat, the only browser we trust.</D>);
  catCommand(args, ctx);
}

function cloudCommand(_args: string[], ctx: ShellCtx) {
  ctx.out(<D>opening private cloud storage…</D>);
  if (typeof window !== "undefined") window.open("/cloud", "_blank");
}

// ---------- registry ----------
export interface Command {
  name: string;
  brief: string;
  run: (args: string[], ctx: ShellCtx) => void;
}

export const COMMANDS: Command[] = [
  { name: "help", brief: "the manual, man-page style (also: man <cmd>)", run: helpCommand },
  { name: "ls", brief: "list posts, projects and topics", run: lsCommand },
  { name: "cat", brief: "read a post, rendered from markdown", run: catCommand },
  { name: "cd", brief: "filter by topic tag (cd .. goes home)", run: cdCommand },
  { name: "whoami", brief: "the about page", run: whoamiCommand },
  { name: "mail", brief: "open the contact composer", run: mailCommand },
  { name: "neofetch", brief: "system info, blog edition", run: neofetchCommand },
  { name: "tree", brief: "the filesystem as a tree", run: treeCommand },
  { name: "theme", brief: "green | amber | mono", run: themeCommand },
  { name: "scanlines", brief: "toggle the CRT overlay", run: scanlinesCommand },
  { name: "sound", brief: "toggle keypress sounds (opt-in)", run: soundCommand },
  { name: "clear", brief: "wipe the screen (ctrl+l too)", run: (_a, ctx) => ctx.clear() },
  { name: "history", brief: "your command history", run: historyCommand },
  { name: "pwd", brief: "where are you", run: (_a, ctx) => ctx.out(pathString(ctx.cwd)) },
  { name: "date", brief: "the clock, with commentary", run: dateCommand },
  { name: "echo", brief: "say it back", run: echoCommand },
  { name: "cowsay", brief: "a consultant, free of charge", run: cowsayCommand },
  { name: "open", brief: "alias for cat (the only browser we trust)", run: openCommand },
  { name: "cloud", brief: "open private cloud storage", run: cloudCommand },
  { name: "/cloud", brief: "open private cloud storage", run: cloudCommand },
  { name: "man", brief: "same as help <cmd>", run: (a, ctx) => helpCommand(a, ctx) },
  // easter eggs (not in completion list below — but man knows some)
  { name: "sudo", brief: "no.", run: sudoCommand },
  { name: "rm", brief: "no.", run: rmCommand },
  { name: "exit", brief: "no.", run: exitCommand },
  { name: "logout", brief: "no.", run: exitCommand },
  { name: "vim", brief: "no.", run: editorCommand },
  { name: "nano", brief: "no.", run: editorCommand },
  { name: "emacs", brief: "no.", run: editorCommand },
  { name: "ping", brief: "pong.", run: pingCommand },
  { name: "top", brief: "modest.", run: topCommand },
  { name: "uname", brief: "honest.", run: unameCommand },
];

const HIDDEN = new Set(["sudo", "rm", "exit", "logout", "vim", "nano", "emacs", "ping", "top", "uname"]);
export const VISIBLE_COMMANDS = COMMANDS.filter((c) => !HIDDEN.has(c.name)).map((c) => c.name);

// ---------- unknown command ----------
export function runInput(input: string, ctx: ShellCtx) {
  const trimmed = input.trim();
  if (!trimmed) return;
  const parts = trimmed.split(/\s+/);
  const cmd = parts[0];
  const args = parts.slice(1);
  const found = COMMANDS.find((c) => c.name === cmd);
  if (found) {
    found.run(args, ctx);
    return;
  }
  const guess = closest(cmd, COMMANDS.map((c) => c.name));
  ctx.err(
    <>
      <R>blogsh:</R> command not found: {cmd}
      {guess && guess !== cmd ? <> — did you mean <A>{guess}</A>?</> : null}
      <D> (type help)</D>
    </>
  );
}

// ---------- closest match ----------
function closest(word: string, list: string[]): string | null {
  let best: string | null = null;
  let bestD = Infinity;
  for (const w of list) {
    const d = levenshtein(word.toLowerCase(), w.toLowerCase());
    if (d < bestD) { bestD = d; best = w; }
  }
  return bestD <= Math.max(2, Math.floor(word.length / 3)) ? best : null;
}

function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
  return dp[a.length][b.length];
}

// ---------- tab completion ----------
export interface CompletionResult {
  ghost: string;
  matches: string[];
  tokenStart: number;
  tokenEnd: number;
}

const COMPLETABLE_FILE_CMDS = new Set(["cat", "man", "help", "open"]);
const MAIL_ADDRS = ["vector@buncai.pages.dev", "hello@buncai.pages.dev"];

function visibleFiles(cwd: Cwd): string[] {
  const files = postsEntries(cwd).map((e) => e.name);
  files.push("about.md");
  if (cwd.scope === "home" || cwd.scope === "projects") {
    for (const pr of PROJECTS) files.push(`projects/${pr.dir}/README.md`);
  }
  return files.sort();
}

export function complete(input: string, cursor: number, cwd: Cwd): CompletionResult {
  const before = input.slice(0, cursor);
  const m = /(^|\s)([^\s]*)$/.exec(before);
  const token = m?.[2] ?? "";
  const tokenStart = before.length - token.length;
  const tokens = before.slice(0, tokenStart).trim().split(/\s+/).filter(Boolean);
  const first = tokens[0] ?? "";

  let pool: string[] = [];
  if (tokens.length === 0) {
    pool = VISIBLE_COMMANDS;
  } else if (COMPLETABLE_FILE_CMDS.has(first)) {
    pool = first === "help" || first === "man" ? VISIBLE_COMMANDS : visibleFiles(cwd);
  } else if (first === "cd") {
    pool = ["..", "~", "topics", "posts", "projects", ...TOPICS.map((t) => t.name)];
    if (cwd.scope === "topic" && cwd.topic) pool = ["..", ...TOPICS.map((t) => t.name)];
  } else if (first === "mail") {
    pool = MAIL_ADDRS;
  } else if (first === "theme") {
    pool = ["green", "amber", "mono"];
  } else if (first === "scanlines" || first === "sound") {
    pool = ["on", "off"];
  } else {
    return { ghost: "", matches: [], tokenStart, tokenEnd: cursor };
  }

  const matches = pool.filter((c) => c.toLowerCase().startsWith(token.toLowerCase()) && c.length > token.length);
  if (matches.length === 0) return { ghost: "", matches: [], tokenStart, tokenEnd: cursor };
  if (matches.length === 1) {
    const pick = matches[0];
    return { ghost: pick.slice(token.length), matches, tokenStart, tokenEnd: cursor };
  }
  // longest common prefix beyond what is typed
  let lcp = matches[0];
  for (const mm of matches) {
    while (!mm.toLowerCase().startsWith(lcp.toLowerCase())) lcp = lcp.slice(0, -1);
  }
  const ghost = lcp.length > token.length ? lcp.slice(token.length) : "";
  return { ghost, matches, tokenStart, tokenEnd: cursor };
}

export function applyCompletion(input: string, cursor: number, res: CompletionResult, addSpace: boolean): { input: string; cursor: number } {
  const token = input.slice(res.tokenStart, res.tokenEnd);
  const full = res.matches[0] ?? token + res.ghost;
  const isDir = full.endsWith("/") || ["..", "~", "topics", "posts", "projects"].includes(full);
  const suffix = res.matches.length === 1 && addSpace && !isDir ? " " : res.matches.length === 1 && isDir ? "/" : "";
  const inserted = full.slice(token.length) + suffix;
  const next = input.slice(0, res.tokenStart) + token + inserted + input.slice(res.tokenEnd);
  const nextCursor = res.tokenStart + token.length + inserted.length;
  return { input: next, cursor: nextCursor };
}

// ---------- man pages ----------
const FULL_HELP = `
HELP(1)                      blog manual                      HELP(1)

NAME
     help — the manual for buncai-shell (blogsh)

SYNOPSIS
     help [command]
     man <command>

DESCRIPTION
     You are inside buncai(1), a blog pretending to be a shell.
     Everything is a file. Nothing is a feed. Type commands, get
     prose. The cursor at the bottom is the whole interface.

BROWSING
     ls [dir] [-l]        list posts, projects and topics
     cat <post.md>        read a post, rendered from markdown
     cd <topic>           filter by tag; cd .. goes home
     tree                 the whole filesystem, as a tree
     pwd                  where are you right now

PEOPLE
     whoami               the about page
     mail [addr]          contact composer (end the body with a \`.)

SHELL
     clear                wipe the screen (also ctrl+l)
     history              what you have typed so far
     echo <text>          say it back
     date                 the clock, with commentary
     neofetch             system information, blog edition
     cowsay <text>        a consultant, free of charge

APPEARANCE
     theme <name>         green | amber | mono
     scanlines [on|off]   toggle the CRT overlay
     sound [on|off]       opt-in keypress sounds (ghostkeys)

KEYS
     Tab                  complete — grey ghost text shows the guess
     Up / Down            walk the command history
     Ctrl+L               clear          Ctrl+C   cancel / fresh line
     Enter                skip the current scroll animation

FILES
     ~/posts/*.md         the blog itself
     ~/projects/*/        things built between posts
     ~/topics/<tag>/      tags, as directories
     ~/about.md           the long version of whoami

BUGS
     The mouse is not supported. That is not a bug; it is a lifestyle.
     Ate my homework once (2025-09-21, unreproducible).

SEE ALSO
     help ls, help cat, help cd, help mail, help whoami

blogsh 1.0                December 2025                 HELP(1)
`;

export const MAN_PAGES: Record<string, string> = {
  ls: `
LS(1)                        blog manual                        LS(1)

NAME
     ls — list what the blog is made of

SYNOPSIS
     ls [dir] [-l]

DESCRIPTION
     With no argument, lists the home directory: topics/,
     projects/, posts/ and about.md.

     Directories are bold; posts glow green. Add -l for the long
     story: size, date and a one-line opinion per file.

EXAMPLES
     ls                everything at ~
     ls posts          the blog, file by file
     ls topics         tags as directories
     ls -l             sizes, dates, commentary

     From ~/topics/retro, \`ls\` shows only retro posts.

SEE ALSO
     cd(1), cat(1), tree(1)

blogsh 1.0                  December 2025                  LS(1)
`,
  cat: `
CAT(1)                       blog manual                      CAT(1)

NAME
     cat — read the blog, one file at a time

SYNOPSIS
     cat <post.md>
     cat about.md
     cat projects/<name>/README.md

DESCRIPTION
     Renders markdown the way a terminal would: underlined
     headings, boxed code, glowing links. No scroll-jacking, no
     cookie banner, no "related articles" — just the file.

EXAMPLES
     cat the-crt-is-a-design-system.md
     cat in-praise-of-the-blinking-cursor.md
     cat projects/ghostkeys/README.md

NOTES
     Filenames tab-complete. The footer of each post suggests a
     related topic; \`cd\` there to keep reading.

blogsh 1.0                  December 2025                 CAT(1)
`,
  cd: `
CD(1)                        blog manual                       CD(1)

NAME
     cd — filter the blog by tag

SYNOPSIS
     cd <topic>
     cd topics | posts | projects
     cd .. | ~ | cd

DESCRIPTION
     Topics are tags wearing directories as a costume. Inside
     ~/topics/<tag>, \`ls\` shows only posts wearing that tag, and
     the prompt wears the path so you always know where you are.

EXAMPLES
     cd retro          posts about old glass
     cd cli            posts about keyboards
     cd topics         browse all tags
     cd ..             up one level
     cd                home

blogsh 1.0                  December 2025                  CD(1)
`,
  whoami: `
WHOAMI(1)                    blog manual                  WHOAMI(1)

NAME
     whoami — the about page

DESCRIPTION
     Prints the dossier of vector, terminal dweller: what gets
     written here, where the mouse went, and how to reach a
     human. The long version is \`cat about.md\`.

SEE ALSO
     mail(1) — to actually reach the human

blogsh 1.0                December 2025               WHOAMI(1)
`,
  mail: `
MAIL(1)                      blog manual                     MAIL(1)

NAME
     mail — write to vector, like it is 1987

SYNOPSIS
     mail [address]

DESCRIPTION
     Opens a composer inline, unix style. You will be asked for
     To: and Subject:, then the body. Finish the body with a
     single \`.\` on its own line, like the ancestors intended.
     Ctrl+C aborts; a delivery transcript follows.

EXAMPLES
     mail                       to vector@buncai.pages.dev
     mail you@example.com       to somebody else, theoretically

NOTES
     Delivery is simulated. The sentiment is not.

blogsh 1.0                 December 2025                MAIL(1)
`,
  theme: `
THEME(1)                     blog manual                   THEME(1)

NAME
     theme — choose your phosphor

SYNOPSIS
     theme [green|amber|mono]

DESCRIPTION
     green   P1 phosphor. The classic. The default. Correct.
     amber   P3 phosphor. Warmer, later, wonderful.
     mono    paper-white on black. For the minimalists.

     With no argument, prints the current theme.

blogsh 1.0                 December 2025               THEME(1)
`,
  neofetch: `
NEOFETCH(1)                  blog manual                NEOFETCH(1)

NAME
     neofetch — system information, blog edition

DESCRIPTION
     A monitor drawn in block characters, an honest uptime (yours,
     not the server's), and a confession about the mouse.

blogsh 1.0                December 2025             NEOFETCH(1)
`,
};
