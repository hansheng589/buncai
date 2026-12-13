"use client";

// buncai — the terminal. One TTY, one prompt, the whole blog.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { POSTS } from "@/lib/posts";
import { PROJECTS, TOPICS } from "@/lib/site";
import { sound } from "@/lib/sound";
import {
  type Cwd,
  type Settings,
  type ShellCtx,
  pathString,
  runInput,
  complete,
  applyCompletion,
  B,
  D,
  DIR,
  A,
} from "@/lib/shell";
import {
  cloudLogin, cloudList, cloudCreate, cloudDelete, cloudRead, cloudSave, cloudRawUrl, cloudUpload, cloudDownload,
  type CloudItem,
} from "@/lib/cloud";

interface Line {
  id: number;
  node: React.ReactNode;
}

type Mode = "boot" | "normal" | "compose" | "cloud-pass" | "cloud" | "cloud-edit";

const PROMPT_USER = "vector";
const PROMPT_HOST = "buncai";

function Prompt({ cwd }: { cwd: Cwd }) {
  return (
    <span className="prompt">
      <span className="tg-bright">{PROMPT_USER}</span>
      <span className="tg-dim">@</span>
      <span className="tg-bright">{PROMPT_HOST}</span>
      <span className="tg-dim">:</span>
      <span className="tg-blue">{pathString(cwd)}</span>
      <span className="tg-dim">$&nbsp;</span>
    </span>
  );
}

export default function Terminal() {
  const [lines, setLines] = useState<Line[]>([]);
  const [input, setInput] = useState("");
  const [cursorPos, setCursorPos] = useState(0);
  const [mode, setMode] = useState<Mode>("boot");
  const [compose, setCompose] = useState<{ stage: "to" | "subject" | "body"; to: string; subject: string; body: string[] }>({ stage: "to", to: "", subject: "", body: [] });
  const [history, setHistory] = useState<string[]>([]);
  const [histIdx, setHistIdx] = useState<number>(-1);
  const [draft, setDraft] = useState("");
  const [cwd, setCwd] = useState<Cwd>({ scope: "home" });
  const [settings, setSettings] = useState<Settings>({ theme: "green", scanlines: true, sound: false });
  const [animating, setAnimating] = useState(false);
  const [typing, setTyping] = useState(false);
  const [clock, setClock] = useState("--:--");
  const [win, setWin] = useState({ w: 1024, h: 768 });
  const cloudToken = useRef<string | null>(null);
  const uploadEl = useRef<HTMLInputElement | null>(null);
  const [cloudFile, setCloudFile] = useState<{ name: string; lines: string[] } | null>(null);

  const idRef = useRef(0);
  const inputEl = useRef<HTMLInputElement | null>(null);
  const scrollEl = useRef<HTMLDivElement | null>(null);
  const animRef = useRef<{ nodes: React.ReactNode[]; timerIds: number[]; shown: number } | null>(null);
  const bootRef = useRef<{ timerIds: number[]; done: boolean }>({ timerIds: [], done: false });
  const typingTimer = useRef<number | null>(null);
  const sessionStart = useRef(Date.now());
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const nextId = () => idRef.current++;

  // ---------- persistence ----------
  useEffect(() => {
    try {
      const raw = localStorage.getItem("buncai-settings");
      if (raw) {
        const s = JSON.parse(raw) as Settings;
        setSettings({ theme: s.theme ?? "green", scanlines: s.scanlines ?? true, sound: s.sound ?? false });
      }
    } catch {}
  }, []);
  useEffect(() => {
    try { localStorage.setItem("buncai-settings", JSON.stringify(settings)); } catch {}
    sound.setEnabled(settings.sound);
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.dataset.scanlines = settings.scanlines ? "on" : "off";
  }, [settings]);

  // ---------- output helpers ----------
  const pushNodes = useCallback((nodes: React.ReactNode[]) => {
    setLines((prev) => [...prev, ...nodes.map((n) => ({ id: nextId(), node: n }))]);
  }, []);

  const flushAnimation = useCallback(() => {
    const a = animRef.current;
    if (!a) return;
    a.timerIds.forEach((t) => clearTimeout(t));
    const rest = a.nodes.slice(a.shown);
    animRef.current = null;
    setAnimating(false);
    if (rest.length) pushNodes(rest);
  }, [pushNodes]);

  const animateNodes = useCallback((nodes: React.ReactNode[], perLineMs = 24) => {
    flushAnimation();
    const a = { nodes, timerIds: [] as number[], shown: 0 };
    animRef.current = a;
    setAnimating(true);
    nodes.forEach((n, i) => {
      const t = window.setTimeout(() => {
        if (!animRef.current || animRef.current !== a) return;
        a.shown++;
        pushNodes([n]);
        a.timerIds = a.timerIds.filter((id) => id !== t);
        if (a.timerIds.length === 0) {
          animRef.current = null;
          setAnimating(false);
        }
      }, i * perLineMs + 40);
      a.timerIds.push(t);
    });
  }, [flushAnimation, pushNodes]);

  // ---------- boot sequence ----------
  useEffect(() => {
    const bootText: string[] = [
      "BUNCAI BIOS v3.14  (c) 1987 Buncai Microsystems",
      "Memory test: 640K .......... OK (enough for anybody)",
      "",
      "  loading /boot/vmlinuz-blog .............. [ OK ]",
      "  mounting /dev/posts ..................... [ OK ]",
      "  mounting /dev/projects .................. [ OK ]",
      "  mounting /dev/ego (read-only) ........... [ OK ]",
      "  starting blogsh 1.0 on tty1 ............. [ OK ]",
      "  mouse support ........................... [ -- ] not found (by design)",
      "",
    ];
    const timers: number[] = [];
    let t = 0;
    bootText.forEach((line, i) => {
      t += i === 0 ? 60 : 105;
      timers.push(window.setTimeout(() => {
        if (bootRef.current.done) return;
        pushNodes([line === "" ? <div key={"b" + i}>&nbsp;</div> : <div key={"b" + i} className="boot-line">{line}</div>]);
      }, t));
    });
    // banner + motd after the hardware is up
    t += 220;
    timers.push(window.setTimeout(() => finishBoot(false), t));
    bootRef.current.timerIds = timers;

    function finishBoot(skipped: boolean) {
      if (bootRef.current.done) return;
      bootRef.current.done = true;
      bootRef.current.timerIds.forEach((id) => clearTimeout(id));
      if (skipped) {
        pushNodes([<div key="skip" className="tg-dim">(boot skipped — the phosphor was warm)</div>]);
      }
      const banner = [
        " ___ _   _ _  _  ___   _   ___ ",
        "| _ ) | | | \\| |/ __| /_\\ |_ _|",
        "| _ \\ |_| | .` | (__ / _ \\ | | ",
        "|___/\\___/|_|\\_|\\___/_/ \\_\\___|",
      ];
      const out: React.ReactNode[] = [
        <pre key="banner" className="banner">{banner.join("\n")}</pre>,
        <div key="m1"><B>buncai</B> — a developer blog that behaves like a shell.</div>,
        <div key="m2"><D>everything here is a file. nothing here is a feed. opinions are volatile.</D></div>,
        <div key="m3"><D>type </D><A>help</A><D> for the manual · </D><A>ls</A><D> to browse · Tab completes · </D><A>sound on</A><D> for keypresses</D></div>,
        <div key="m4">&nbsp;</div>,
      ];
      if (skipped) pushNodes(out);
      else {
        // reveal motd quickly but gently
        out.forEach((n, i) => timers.push(window.setTimeout(() => pushNodes([n]), i * 90)));
      }
      setMode("normal");
      window.setTimeout(() => inputEl.current?.focus(), 50);
    }

    (window as unknown as { __finishBoot?: () => void }).__finishBoot = () => finishBoot(true);
    return () => {
      timers.forEach((id) => clearTimeout(id));
      bootRef.current.timerIds.forEach((id) => clearTimeout(id));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const skipBoot = useCallback(() => {
    const fn = (window as unknown as { __finishBoot?: () => void }).__finishBoot;
    if (fn) fn();
  }, []);

  // ---------- shell ctx ----------
  const makeCtx = useCallback((): ShellCtx => {
    return {
      cwd,
      settings,
      history,
      sessionStart: sessionStart.current,
      win,
      out: (...nodes: React.ReactNode[]) => pushNodes(nodes),
      outText: (ls: string[], cls?: string) => pushNodes(ls.map((l, i) => <div key={i} className={cls}>{l || "\u00a0"}</div>)),
      animate: (nodes: React.ReactNode[], perLineMs?: number) => animateNodes(nodes, perLineMs ?? 24),
      clear: () => setLines([]),
      setCwd: (c: Cwd) => setCwd(c),
      setTheme: (t: Settings["theme"]) => setSettings((s) => ({ ...s, theme: t })),
      setScanlines: (on: boolean) => setSettings((s) => ({ ...s, scanlines: on })),
      setSound: (on: boolean) => setSettings((s) => ({ ...s, sound: on })),
      startMail: (addr: string | null) => {
        setCompose({ stage: "to", to: addr ?? "", subject: "", body: [] });
        setMode("compose");
        pushNodes([
          <div key="mi1"><D>mail: composing. End the body with a single </D><A>.</A><D> on its own line — </D><A>ctrl+c</A><D> aborts.</D></div>,
        ]);
      },
      startCloud: () => {
        if (cloudToken.current) {
          setMode("cloud");
          pushNodes([<div key="cl0"><D>cloud: sudah login. ketik </D><A>help</A><D> untuk perintah, </D><A>quit</A><D> untuk keluar.</D></div>]);
          void showCloudList();
        } else {
          setMode("cloud-pass");
          pushNodes([<div key="cl0"><D>cloud storage — masukkan password:</D></div>]);
        }
      },
      err: (...nodes: React.ReactNode[]) => {
        pushNodes(nodes);
        sound.play("error");
      },
    };
  }, [cwd, settings, history, win, pushNodes, animateNodes]);

  // ---------- scrolling ----------
  useEffect(() => {
    const el = scrollEl.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines, input, mode]);

  // ---------- clock + resize ----------
  useEffect(() => {
    const tick = () => {
      const d = new Date();
      setClock(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
    };
    tick();
    const t = window.setInterval(tick, 20000);
    const onResize = () => setWin({ w: window.innerWidth, h: window.innerHeight });
    onResize();
    window.addEventListener("resize", onResize);
    return () => { clearInterval(t); window.removeEventListener("resize", onResize); };
  }, []);

  // ---------- keep caret synced ----------
  useEffect(() => {
    const el = inputEl.current;
    if (el && document.activeElement === el) el.setSelectionRange(cursorPos, cursorPos);
  }, [cursorPos, input]);

  // ---------- compose prompts ----------
  function composePrompt(): React.ReactNode {
    if (compose.stage === "to") return <span className="prompt"><A>To: </A></span>;
    if (compose.stage === "subject") return <span className="prompt"><A>Subject: </A></span>;
    return <span className="prompt tg-dim">│&nbsp;</span>;
  }


  // ---------- cloud storage ----------
  const fmtSize = (n: number) => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`;

  const showCloudList = useCallback(async () => {
    const token = cloudToken.current;
    if (!token) return;
    try {
      const items = await cloudList(token);
      if (items.length === 0) {
        pushNodes([<div key="cle"><D>(cloud kosong — buat file pertama: </D><A>new namafile.txt</A><D>)</D></div>]);
        return;
      }
      pushNodes([
        <div key="clh"><D>── cloud files ─────────────────────────────</D></div>,
        ...items.map((it: CloudItem, i: number) => (
          <div key={"cli" + i}>
            {it.isDir ? <DIR>{it.name}/</DIR> : <B>{it.name}</B>}
            <D>{`  ${it.isDir ? "" : fmtSize(it.size)}`}</D>
          </div>
        )),
        <div key="clf"><D>new &lt;nama&gt; · del &lt;nama&gt; · files &lt;nama&gt; · upload · download &lt;nama&gt; · quit</D></div>,
      ]);
    } catch (e) {
      pushNodes([<div key="clerr" className="tg-red">cloud: {e instanceof Error ? e.message : "error"}</div>]);
    }
  }, [pushNodes]);

  const handleCloudPassEnter = useCallback(async () => {
    const password = input;
    setInput("");
    setCursorPos(0);
    pushNodes([<div className="echo-line"><A>Password: </A><span className="tg-dim">{"•".repeat(password.length)}</span></div>]);
    try {
      cloudToken.current = await cloudLogin(password);
      setMode("cloud");
      pushNodes([<div key="clok"><B>cloud: login berhasil.</B> <D>ketik </D><A>help</A><D> untuk perintah, </D><A>quit</A><D> untuk keluar.</D></div>]);
      await showCloudList();
    } catch (e) {
      setMode("normal");
      pushNodes([<div key="clbad" className="tg-red">cloud: {e instanceof Error ? e.message : "login gagal"}</div>]);
    }
  }, [input, pushNodes, showCloudList]);

  const handleCloudEnter = useCallback(async () => {
    const raw = input.trim();
    setInput("");
    setCursorPos(0);
    pushNodes([<div className="echo-line"><span className="prompt"><span className="tg-cyan">cloud</span><span className="tg-dim">:/$&nbsp;</span></span><span>{raw}</span></div>]);
    if (!raw) return;
    const token = cloudToken.current;
    if (!token) { setMode("normal"); return; }
    const parts = raw.split(/\s+/);
    const cmd = parts[0].replace(/^\//, "").toLowerCase();
    const name = parts.slice(1).join(" ").trim();
    const needName = () => pushNodes([<div key="clnn" className="tg-red">cloud: tulis nama filenya, contoh: {cmd} catatan.txt</div>]);
    try {
      if (cmd === "quit" || cmd === "exit") {
        setMode("normal");
        pushNodes([<div key="clq"><D>cloud: keluar. sampai jumpa, boss.</D></div>]);
      } else if (cmd === "help") {
        pushNodes([
          <div key="ch1"><A>new &lt;nama&gt;</A><D> — buat file baru lalu langsung edit</D></div>,
          <div key="ch2"><A>del &lt;nama&gt;</A><D> — hapus file</D></div>,
          <div key="ch3"><A>files &lt;nama&gt;</A><D> — buka file untuk dibaca/diedit</D></div>,
          <div key="ch4"><A>ls</A><D> — daftar file</D></div>,
          <div key="ch7"><A>upload</A><D> — unggah file dari perangkat ini</D></div>,
          <div key="ch8"><A>download &lt;nama&gt;</A><D> — unduh file ke perangkat ini</D></div>,
          <div key="ch5"><A>quit</A><D> — keluar dari cloud</D></div>,
          <div key="ch6"><D>di dalam file: ketik baris untuk menambah, </D><A>exit</A><D> untuk simpan &amp; keluar</D></div>,
        ]);
      } else if (cmd === "ls" || cmd === "list") {
        await showCloudList();
      } else if (cmd === "new") {
        if (!name) return needName();
        await cloudCreate(token, name);
        setCloudFile({ name, lines: [] });
        setMode("cloud-edit");
        pushNodes([
          <div key="clnew"><B>{name}</B><D> dibuat. ketik isi file baris demi baris, akhiri dengan </D><A>exit</A><D> untuk menyimpan.</D></div>,
        ]);
      } else if (cmd === "del" || cmd === "delete" || cmd === "rm") {
        if (!name) return needName();
        await cloudDelete(token, name);
        pushNodes([<div key="cldel"><D>{name} dihapus.</D></div>]);
        await showCloudList();
      } else if (cmd === "files" || cmd === "open" || cmd === "cat") {
        if (!name) return needName();
        const content = await cloudRead(token, name);
        const lines = content.length ? content.replace(/\n$/, "").split("\n") : [];
        setCloudFile({ name, lines });
        setMode("cloud-edit");
        pushNodes([
          <div key="clopen"><D>── {name} ─────────────────────────────</D></div>,
          ...(lines.length ? lines.map((l, i) => <div key={"cll" + i}>{l || "\u00a0"}</div>) : [<div key="clempty"><D>(file kosong)</D></div>]),
          <div key="clhint"><D>ketik baris untuk menambah di akhir · </D><A>exit</A><D> simpan &amp; keluar · unduh: </D><a href={cloudRawUrl(token, name)} target="_blank" rel="noreferrer">{name}</a></div>,
        ]);
      } else if (cmd === "upload") {
        pushNodes([<div key="clup"><D>pilih file dari perangkat kamu…</D></div>]);
        uploadEl.current?.click();
      } else if (cmd === "download" || cmd === "dl") {
        if (!name) return needName();
        await cloudDownload(token, name);
        pushNodes([<div key="cldl"><B>{name}</B><D> diunduh ke perangkat kamu.</D></div>]);
      } else {
        pushNodes([<div key="clunk" className="tg-red">cloud: perintah tidak dikenal: {cmd} (ketik help)</div>]);
      }
    } catch (e) {
      pushNodes([<div key="clerr2" className="tg-red">cloud: {e instanceof Error ? e.message : "error"}</div>]);
    }
  }, [input, pushNodes, showCloudList]);

  const handleCloudEditEnter = useCallback(async () => {
    const raw = input;
    setInput("");
    setCursorPos(0);
    const file = cloudFile;
    const token = cloudToken.current;
    if (!file || !token) { setMode("cloud"); return; }
    const trimmed = raw.trim().replace(/^\//, "").toLowerCase();
    if (trimmed === "exit" || trimmed === `exit ${file.name.toLowerCase()}`) {
      pushNodes([<div className="echo-line"><span className="prompt tg-dim">│&nbsp;</span><span>{raw}</span></div>]);
      try {
        await cloudSave(token, file.name, file.lines.join("\n") + (file.lines.length ? "\n" : ""));
        pushNodes([<div key="clsaved"><B>{file.name}</B><D> tersimpan ({file.lines.length} baris).</D></div>]);
      } catch (e) {
        pushNodes([<div key="clsaveerr" className="tg-red">cloud: {e instanceof Error ? e.message : "gagal menyimpan"}</div>]);
      }
      setCloudFile(null);
      setMode("cloud");
      await showCloudList();
      return;
    }
    pushNodes([<div className="echo-line tg-dim">│ {raw || "\u00a0"}</div>]);
    setCloudFile({ name: file.name, lines: [...file.lines, raw] });
  }, [input, cloudFile, pushNodes, showCloudList]);

  // ---------- command execution ----------
  const execute = useCallback((raw: string) => {
    const echo =
      modeRef.current === "compose" ? null : (
        <div className="echo-line">
          <Prompt cwd={cwd} />
          <span>{raw}</span>
        </div>
      );
    if (echo) pushNodes([echo]);
    const ctx = makeCtx();
    runInput(raw, ctx);
  }, [cwd, makeCtx, pushNodes]);

  const handleComposeEnter = useCallback(() => {
    const ctx = makeCtx();
    const value = input;
    if (compose.stage === "to") {
      const to = value.trim() || "vector@buncai.pages.dev";
      pushNodes([<div className="echo-line"><A>To: </A>{to}</div>]);
      setCompose((c) => ({ ...c, to, stage: "subject" }));
    } else if (compose.stage === "subject") {
      pushNodes([<div className="echo-line"><A>Subject: </A>{value || "(no subject — very 1987)"}</div>]);
      setCompose((c) => ({ ...c, subject: value, stage: "body" }));
    } else {
      if (value.trim() === ".") {
        pushNodes([<div className="echo-line tg-dim">│ .</div>]);
        setMode("normal");
        setInput("");
        setCursorPos(0);
        const transcript = [
          <div key="t0">&nbsp;</div>,
          <div key="t1" className="tg-dim">── smtp transcript ─────────────────────────────</div>,
          <div key="t2"><D>helo buncai.pages.dev</D></div>,
          <div key="t3"><D>250 buncai.pages.dev greets you</D></div>,
          <div key="t4"><D>mail from:</D> &lt;vector@buncai.pages.dev&gt;</div>,
          <div key="t5"><D>250 ok</D></div>,
          <div key="t6"><D>rcpt to:</D> &lt;{compose.to}&gt;</div>,
          <div key="t7"><D>250 ok — recipient exists, probably</D></div>,
          <div key="t8"><D>data ... {compose.body.length} line(s), end with .</D></div>,
          <div key="t9"><B>250 queued</B> <D>as BEEF-CAFE-1987 — vector reads mail the old way: slowly.</D></div>,
          <div key="t10">&nbsp;</div>,
        ];
        animateNodes(transcript, 110);
        return;
      }
      pushNodes([<div className="echo-line tg-dim">│ {value || "\u00a0"}</div>]);
      setCompose((c) => ({ ...c, body: [...c.body, value] }));
    }
    setInput("");
    setCursorPos(0);
  }, [compose, input, makeCtx, pushNodes, animateNodes]);

  const handleEnter = useCallback(() => {
    if (mode === "boot") { skipBoot(); return; }
    if (animating) { flushAnimation(); return; }
    if (mode === "compose") { handleComposeEnter(); return; }
    if (mode === "cloud-pass") { void handleCloudPassEnter(); return; }
    if (mode === "cloud") { void handleCloudEnter(); return; }
    if (mode === "cloud-edit") { void handleCloudEditEnter(); return; }
    const raw = input;
    setInput("");
    setCursorPos(0);
    setHistIdx(-1);
    setDraft("");
    if (raw.trim()) {
      setHistory((h) => [...h, raw]);
      execute(raw);
    } else {
      pushNodes([<div className="echo-line"><Prompt cwd={cwd} /><span>&nbsp;</span></div>]);
    }
  }, [mode, animating, input, cwd, execute, pushNodes, skipBoot, flushAnimation, handleComposeEnter, handleCloudPassEnter, handleCloudEnter, handleCloudEditEnter]);

  // ---------- tab completion ----------
  const handleTab = useCallback(() => {
    if (mode !== "normal" || animating) return;
    const res = complete(input, cursorPos, cwd);
    if (!res || res.matches.length === 0) return;
    if (res.matches.length > 1) {
      // bash-style: show the options, then complete the common prefix
      pushNodes([
        <div className="echo-line">
          <Prompt cwd={cwd} />
          <span>{input}</span>
        </div>,
        <div className="completion-list">
          {res.matches.map((mm) => <span key={mm} className="completion-item">{mm.endsWith("/") || ["..", "~", "topics", "posts", "projects"].includes(mm) ? <DIR>{mm}</DIR> : <B>{mm}</B>}</span>)}
        </div>,
      ]);
    }
    const applied = applyCompletion(input, cursorPos, res, true);
    setInput(applied.input);
    setCursorPos(applied.cursor);
    sound.play("toggle");
  }, [input, cursorPos, cwd, mode, animating, pushNodes]);

  // ---------- history ----------
  const historyNav = useCallback((dir: -1 | 1) => {
    if (mode !== "normal") return;
    const h = history;
    if (h.length === 0) return;
    let idx = histIdx;
    if (idx === -1 && dir === -1) {
      setDraft(input);
      idx = h.length;
    }
    idx += dir;
    if (idx >= h.length) idx = h.length - 1;
    if (idx < 0) {
      setHistIdx(-1);
      setInput(draft);
      setCursorPos(draft.length);
      return;
    }
    setHistIdx(idx);
    setInput(h[idx]);
    setCursorPos(h[idx].length);
  }, [history, histIdx, input, draft, mode]);

  // ---------- key handling ----------
  const onKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    // boot: any key skips
    if (modeRef.current === "boot") { e.preventDefault(); skipBoot(); return; }
    // keep cursor solid while typing
    setTyping(true);
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = window.setTimeout(() => setTyping(false), 420);

    if (e.key === "Enter") {
      e.preventDefault();
      sound.play("enter");
      handleEnter();
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      handleTab();
      return;
    }
    if (e.ctrlKey && (e.key === "l" || e.key === "L")) {
      e.preventDefault();
      setLines([]);
      return;
    }
    if (e.ctrlKey && (e.key === "c" || e.key === "C")) {
      e.preventDefault();
      if (modeRef.current === "compose") {
        pushNodes([
          <div className="echo-line"><span className="tg-dim">^C</span></div>,
          <div className="tg-dim">mail: aborted. drafts do not exist here.</div>,
        ]);
        setMode("normal");
      } else {
        pushNodes([<div className="echo-line"><Prompt cwd={cwd} /><span>{input}</span><span className="tg-dim">^C</span></div>]);
      }
      setInput("");
      setCursorPos(0);
      setHistIdx(-1);
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      historyNav(-1);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      historyNav(1);
      return;
    }
    if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      const el = scrollEl.current;
      if (el) el.scrollTop += (e.key === "PageDown" ? 1 : -1) * el.clientHeight * 0.8;
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.length === 1 || e.key === "Backspace" || e.key === "Delete") {
      sound.play("key");
    }
  }, [handleEnter, handleTab, historyNav, cwd, input, pushNodes, skipBoot]);

  const onInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setInput(e.target.value);
    const pos = e.target.selectionStart ?? e.target.value.length;
    setCursorPos(pos);
  }, []);

  const focusInput = useCallback(() => {
    inputEl.current?.focus();
  }, []);

  // ---------- status bar chips ----------
  const chip = (label: string, value: string, onClick: () => void, title: string) => (
    <button className="chip" onClick={onClick} title={title}>
      {label}:{value}
    </button>
  );

  const cycleTheme = () => {
    const order: Settings["theme"][] = ["green", "amber", "mono"];
    const next = order[(order.indexOf(settings.theme) + 1) % order.length];
    setSettings((s) => ({ ...s, theme: next }));
    sound.play("toggle");
  };

  // ---------- ghost text ----------
  const ghost = mode === "normal" && !animating ? complete(input, cursorPos, cwd).ghost : "";
  const masked = mode === "cloud-pass";
  const shown = masked ? "•".repeat(input.length) : input;
  const before = shown.slice(0, cursorPos);
  const atChar = shown.slice(cursorPos, cursorPos + 1) || "\u00a0";
  const after = shown.slice(cursorPos + 1);

  return (
    <div className={`crt theme-${settings.theme}`} onClick={focusInput}>
      <div className="statusbar">
        <span className="sb-left">▚ buncai — tty1</span>
        <span className="sb-right">
          <span className="sb-hint">type `help`</span>
          {chip("crt", settings.scanlines ? "on" : "off", () => setSettings((s) => ({ ...s, scanlines: !s.scanlines })), "toggle CRT scanlines")}
          {chip("snd", settings.sound ? "on" : "off", () => setSettings((s) => ({ ...s, sound: !s.sound })), "toggle keypress sound (opt-in)")}
          {chip("phosphor", settings.theme, cycleTheme, "cycle phosphor theme")}
          <span className="sb-clock">{clock}</span>
        </span>
      </div>
      <div className="screen">
        <div className="output" ref={scrollEl}>
          {lines.map((l) => (
            <div className="oline" key={l.id}>{l.node}</div>
          ))}
        </div>
        <div className="inputline">
          {mode === "normal" && <Prompt cwd={cwd} />}
          {mode === "compose" && composePrompt()}
          {mode === "cloud-pass" && <span className="prompt"><A>Password: </A></span>}
          {mode === "cloud" && <span className="prompt"><span className="tg-cyan">cloud</span><span className="tg-dim">:/$&nbsp;</span></span>}
          {mode === "cloud-edit" && <span className="prompt tg-dim">{cloudFile ? cloudFile.name : ""} │&nbsp;</span>}
          <span className="input-text">
            <span>{before}</span>
            <span className={typing ? "cursor cursor-solid" : "cursor"}>{atChar}</span>
            {after && <span>{after}</span>}
            {ghost && <span className="ghost" key={ghost}>{ghost}</span>}
          </span>
          <input
            ref={uploadEl}
            type="file"
            multiple
            style={{ display: "none" }}
            aria-label="upload file"
            onChange={async (e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              const token = cloudToken.current;
              if (!token || files.length === 0) return;
              for (const f of files) {
                try {
                  pushNodes([<div key={"up" + f.name}><D>mengunggah {f.name} ({fmtSize(f.size)})…</D></div>]);
                  await cloudUpload(token, f);
                  pushNodes([<div key={"upd" + f.name}><B>{f.name}</B><D> terunggah.</D></div>]);
                } catch (err) {
                  pushNodes([<div key={"upe" + f.name} className="tg-red">cloud: {err instanceof Error ? err.message : "upload gagal"}</div>]);
                }
              }
              await showCloudList();
              inputEl.current?.focus();
            }}
          />
          <input
            ref={inputEl}
            className="ghost-input"
            value={input}
            onChange={onInputChange}
            onKeyDown={onKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            aria-label="terminal input"
          />
        </div>
      </div>
      <div className="crt-overlay" aria-hidden="true">
        <div className="scanlines" />
        <div className="rollband" />
        <div className="vignette" />
      </div>
    </div>
  );
}
