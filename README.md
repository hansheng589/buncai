# phosphor.blog — a developer blog that behaves like a shell

A terminal-style developer blog. The entire site emulates a TTY: visitors type
commands to navigate, output renders above a persistent prompt at the bottom.

## Commands

| command | what it does |
| --- | --- |
| `help` | man-page style manual (scrolls in like a real man page) |
| `ls` | list posts and projects (works in `/posts`, `/projects`, `/topics`) |
| `cat <post.md>` | open a post, rendered from Markdown |
| `cd <dir>` | navigate: `posts`, `projects`, `topics/<tag>` |
| `whoami` | the about page |
| `mail [addr]` | contact form composer (`mail` alone uses the default address) |
| `sound on \| off` | opt-in keypress sounds (off by default) |
| `crt on \| off` | toggle the CRT scanline overlay |
| `theme green \| amber \| mono` | phosphor themes |
| `neofetch`, `uptime`, `history`, `clear`, `pwd`, `echo`, `date`, `exit` | the classics |

## Details

- Cursor blinks at **1.06 s** — the CRT-accurate rate; pauses while you type.
- **Tab completion** with grey ghost text preview; second Tab lists options bash-style.
- **Arrow up/down** walks command history (per-session).
- **Boot sequence** on load — press any key to skip.
- Status bar chips toggle scanlines / sound / theme without typing.
- Settings persist in `localStorage`.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
```

Production:

```bash
npm run build
npm start
```

## Edit the content

- Posts live in `lib/posts.ts` (`POSTS` array: slug, title, date, tags, markdown body).
- Projects, topics, about text and ASCII art live in `lib/site.ts`.
- Your handle/host in the prompt: `PROMPT_USER` / `PROMPT_HOST` in `components/Terminal.tsx`.
- Fonts: JetBrains Mono via Google Fonts in `app/layout.tsx`.

## Stack

Next.js 15 (App Router) + React 19 + TypeScript. No other runtime dependencies —
the markdown renderer, shell engine and Web Audio sounds are hand-rolled in `lib/`.

## Live

Deployed on Cloudflare Pages: https://buncai.pages.dev
