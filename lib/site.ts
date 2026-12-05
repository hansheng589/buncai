// phosphor.blog — site metadata, projects, topics, about, boot sequence.

export const BANNER = String.raw` ___ _  _  ___  ___ ___ _  _  ___  ___
| _ \ || |/ _ \/ __| _ \ || |/ _ \| _ \
|  _/ __ | (_) \__ \  _/ __ | (_) |   /
|_| |_||_|\___/|___/_| |_||_|\___/|_|_`;

export const MOTD = [
  "Welcome to phosphor.blog — a blog that thinks it is a shell.",
  "Everything here is a file. Nothing here is a feed.",
  "Type `help` for the manual. Tab completes. Up-arrow recalls.",
];

export const BOOT_LINES: { text: string; delay: number }[] = [
  { text: "PHOSPHOR BIOS v3.14  (c) 1987 Phosphor Microsystems", delay: 120 },
  { text: "Memory test: 640K .......... OK (enough for anybody)", delay: 160 },
  { text: "Loading /boot/vmlinuz-blog ............... [ OK ]", delay: 140 },
  { text: "Mounting /dev/posts on /home/vector ....... [ OK ]", delay: 110 },
  { text: "Mounting /dev/projects .................... [ OK ]", delay: 100 },
  { text: "Mounting /dev/ego (read-only) ............. [ OK ]", delay: 110 },
  { text: "Starting phosphor-shell 1.0 on tty1 ....... [ OK ]", delay: 120 },
  { text: "Mouse support ............................. [ -- ] not found (not a bug)", delay: 90 },
  { text: "", delay: 60 },
];

export interface Project {
  dir: string;
  name: string;
  desc: string;
  stack: string[];
  status: string;
  readme: string;
}

export const PROJECTS: Project[] = [
  {
    dir: "crt-sim",
    name: "crt-sim",
    desc: "a CRT simulator that lies beautifully",
    stack: ["WebGL", "GLSL", "typescript"],
    status: "it rendered one (1) perfect frame once and refuses to repeat it",
    readme: `# crt-sim

A WebGL CRT simulator. Not a filter — a *lie with physics*: phosphor
persistence, beam convergence error, aperture-grille shadow, the hum.

## usage

\`\`\`sh
$ npm i crt-sim
\`\`\`

\`\`\`js
import { lie } from "crt-sim";
lie(canvas, { phosphor: "p1-green", glow: 0.8, roll: true });
\`\`\`

## why

Because flat dark-mode "terminal style" is a costume, and a costume
should at least be *researched*. crt-sim models the beam, not the vibe.

## status

Works. The bloom pass has opinions about your color choices and will
win. See docs/shader-notes.md for the convergence math (it is two
triangles and a sin wave, like everything else).`,
  },
  {
    dir: "ghostkeys",
    name: "ghostkeys",
    desc: "keyboard sounds for people who type alone",
    stack: ["WebAudio", "typescript"],
    status: "powers the keypress sound on this very page — opt in with `sound on`",
    readme: `# ghostkeys

Synthesized mechanical keyboard sounds in 11 KB of WebAudio. No
samples, no assets, no "tactile-blue.wav". Every key is an oscillator,
a noise burst, and a small lie.

## usage

\`\`\`js
import { board } from "ghostkeys";
const keys = board({ profile: "buckling-spring", volume: 0.1 });
input.addEventListener("keydown", keys.press);
\`\`\`

## profiles

- \`buckling-spring\` — legal in most jurisdictions
- \`mx-brown\` — apologetic
- \`mx-blue\` — your colleagues have requested this not be used
- \`type-i\` — 1970s office ambience included free

## why

Typing in a terminal should *sound* like typing. Silence is for
laptops that are ashamed of themselves. This blog runs ghostkeys on
its input line — \`sound on\` to hear it.`,
  },
  {
    dir: "blinkenlights",
    name: "blinkenlights",
    desc: "a tmux status bar with unnecessary feelings",
    stack: ["POSIX sh", "awk"],
    status: "stable. the moon phase cannot be removed, do not ask",
    readme: `# blinkenlights

A 40-line POSIX-sh tmux status bar. Sessions, git branch, battery,
load — and the phase of the moon, because 1987 software showed the
date and so will we.

## install

\`\`\`sh
$ git clone blinkenlights && sh blinkenlights/install.sh
\`\`\`

## philosophy

- No plugins. \`awk\` is a plugin.
- One color. It is green.
- If it cannot fit in 40 lines it cannot fit in a status bar.

## history

Written on a train because the default bar had *nine* segments and I
use three. The moon phase stayed after review. Some features are
culture, not utility.`,
  },
];

export interface Topic {
  name: string;
  desc: string;
}

export const TOPICS: Topic[] = [
  { name: "retro", desc: "old glass, new opinions" },
  { name: "design", desc: "screens, and what they refuse to be" },
  { name: "ux", desc: "the machine listening to you" },
  { name: "cli", desc: "the keyboard as a way of life" },
  { name: "writing", desc: "plain text, plain words" },
  { name: "health", desc: "the body is also an interface" },
];

export const ABOUT = {
  handle: "vector",
  host: "phosphor",
  lines: [
    ["who", "vector — terminal dweller, phosphor farmer"],
    ["writes", "about interfaces of the past to argue about interfaces of the future"],
    ["location", "somewhere between two monitors (one of them is a CRT)"],
    ["editor", "the kind with a modal personality"],
    ["currently", "rebuilding a 1987 blog engine for no reason at all"],
    ["belief", "the keyboard is a language; the mouse is a lane change"],
  ],
  stats: [
    ["uptime", "awake since 1987, roughly"],
    ["posts", "six. quality over feed."],
    ["shells spawned", "yes"],
    ["coffee", "overflowing (buffer has no bound)"],
    ["mouse", "in a drawer. see: i-deleted-my-mouse.md"],
  ],
  contact: "mail vector@phosphor.blog   -- or just type: mail",
  pgp: "640K 4EVR DEAD BEEF CAFE BABE (do not trust, it is vibes-based)",
};

export const ASCII_FACE = [
  "   ,-------.",
  "  ( o     o )    vector",
  "  (    -    )    terminal dweller, phosphor farmer",
  "   '-------'",
];

export function projectByDir(dir: string): Project | undefined {
  return PROJECTS.find((p) => p.dir === dir);
}
