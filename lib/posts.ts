// phosphor.blog — post corpus. Every post is markdown, exactly as `cat` renders it.

export interface Post {
  slug: string; // filename without .md
  file: string; // filename with .md
  title: string;
  date: string; // ISO-ish
  tags: string[];
  minutes: number;
  md: string; // body markdown (front matter is data, not text)
}

export const POSTS: Post[] = [
  {
    slug: "the-crt-is-a-design-system",
    file: "the-crt-is-a-design-system.md",
    title: "the CRT is a design system",
    date: "2025-12-01",
    tags: ["retro", "design"],
    minutes: 4,
    md: `The first computer I loved was a burden. Fourteen inches of curved glass
that hummed at 15 kHz — a pitch you do not hear so much as *feel*, right
behind the eyes. It weighed more than my laptop, my monitor, and most of
my opinions combined.

And it was the best-designed interface I have ever used.

## scarcity is a design system

Modern design systems ship with a component library, a Figma file, and a
chat channel where people argue about border radius for a week. The CRT
shipped with *physics*:

- **one phosphor.** Green. Not a palette with twelve shades of green —
  one green, glowing, because the gun had one gun.
- **eighty columns.** Not "responsive". Eighty. Your line breaks were a
  contract, signed in front of witnesses.
- **640K.** You did not lazy-load. You *decided*.
- **1.06 seconds.** The cursor blink interval, tuned so the eye rests on
  the text between pulses.

You could not add a sidebar. You could not add a badge. Every element on
that screen survived a knife fight with the line budget. What remained
was information, glowing.

## we stole the glow, not the discipline

The CRT look is back: scanline overlays, phosphor gradients, text-shadow
values sampled from a 1984 service manual. The *aesthetic* escaped. The
*constraint* did not.

\`\`\`text
modern "terminal style"   = 1 CRT look, 40 typefaces, 9 grays, 4 weights
an actual terminal        = 1 typeface, 2 weights, 1 gray (it is green,
                            it is enough)
\`\`\`

Dark mode without a reason is just beige with better public relations. I
am not against decoration. I am against decoration that cannot answer
the question: *what did you remove to earn this?*

## the homework

Before you add an element to a screen, write down the constraint it is
replying to. If the answer is "I saw a screenshot on the internet", put
it back in the box and close the lid.

The CRT is gone. Its discipline is still available, and it costs exactly
one question: **what does this screen refuse to be?**

> A design system is not a set of parts. It is a set of refusals.`,
  },
  {
    slug: "in-praise-of-the-blinking-cursor",
    file: "in-praise-of-the-blinking-cursor.md",
    title: "in praise of the blinking cursor",
    date: "2025-11-14",
    tags: ["retro", "ux"],
    minutes: 3,
    md: `Watch any text field, anywhere, and look for the thing that breathes.

It is the cursor. A block of nothing, blinking at roughly one second —
1.06 seconds if you tune it the way the old terminals did, a cadence
slow enough for the eye to rest on the text between pulses, fast enough
that the machine still feels awake.

## the only honest element

Every other part of an interface *claims*. Buttons claim to be pressable.
Banners claim to be important. Empty states claim the emptiness is
somehow for you. The cursor makes exactly one claim, and it is the only
claim a computer can make honestly:

> I am listening. Right now. To you.

No spinner apologizes this well. A spinner says "wait". A blink says
"here". Fifty years of interface research and we have not improved on a
rectangle that turns itself off and on.

## a cadence, not an animation

The blink is not decoration; it is a *heartbeat*. The old hardware
blinked because the hardware had to — the refresh logic was cheap, the
phosphor would burn if you let it sit. The constraint produced a rhythm,
and the rhythm produced trust.

\`\`\`text
1.06s  = long enough to finish a thought
       = short enough to finish a doubt
\`\`\`

Set your blink to 300ms and the interface trembles like it is lying.
Set it to 2s and it dies between pulses. There is a sweet spot and it is
not a taste question — it is a pulse question.

## homework

Keep something blinking somewhere. Not a spinner — spinners apologize
for the wait. A blink *promises* presence. Type into it. Watch it
listen. That is the whole product.`,
  },
  {
    slug: "tab-completion-is-a-love-language",
    file: "tab-completion-is-a-love-language.md",
    title: "tab completion is a love language",
    date: "2025-11-02",
    tags: ["cli", "ux"],
    minutes: 3,
    md: `Tab completion is the most intimate thing software does.

Somewhere around the third week with a new tool, the machine starts
finishing your sentences. You type \`git che\`, press a grey little key,
and the command blossoms into \`git checkout\`. You did not memorize the
vocabulary. The machine *learned yours*.

## autocomplete is surveillance, completion is courtship

A search box that guesses "cute boots" before you finish typing is
running probability on you — a crowd of strangers pushed through your
keystrokes. A shell completing \`~/.conf\` into \`.config/\` is doing
something quieter: reading *your* filesystem, *your* history, *your*
current directory, and offering back the one word you meant.

Grey ghost text hanging off the end of your cursor is the software
equivalent of a raised eyebrow. Take it or leave it — but it was
offered.

## tab as documentation

Here is the opinion: **a CLI without completion is undocumented, and a
CLI whose completion is richer than its man page is the only kind of
honest CLI.**

\`\`\`sh
$ mycli <TAB>
build      deploy     doctor     help       init
logs       plan       rollback   status     up
\`\`\`

Ten verbs, every one of them reachable by a grey key and a bad memory.
Nobody reads docs at 2 a.m. during an incident. Everybody presses the
biggest key on the keyboard.

## homework

Spend an afternoon completing things people did not ask you to complete:
flags, topic names, file slugs. Then watch someone else use it and feel
what they feel when the machine hands them the exact word.

> Love is attention repeated until it looks like reflex.`,
  },
  {
    slug: "i-deleted-my-mouse",
    file: "i-deleted-my-mouse.md",
    title: "i deleted my mouse and my wrist wrote me a thank-you note",
    date: "2025-10-19",
    tags: ["cli", "health"],
    minutes: 4,
    md: `Thirty days ago I put the mouse in a drawer. Not for productivity — for
the wrist, which had started filing complaints through the nerves,
CC'ing the elbow.

## the rules

- Mouse stays in the drawer. Reaching for it counts as failure.
- Everything I do daily must be reachable from the home row.
- Exceptions: photos, maps, and the Figma I pretend not to own.

## week one was a lie

Week one I was 40% slower and 400% louder (that is the sound of a man
discovering that his window manager has thirty shortcuts he never
learned). The drawer stared at me like a fridge at midnight.

## the swaps that stuck

- **app switching:** alt-h/j/k/l, window tiling, no dock hunting.
- **text:** the vim motions I pretended to know, actually known.
- **browser:** hint mode for links. You have not lived until clicking
  is a three-character regex.
- **files:** \`fzf\` over everything. \`cd\` is a feeling now, not a
  click.

## what changed

By week three the wrist stopped drafting memos. By week four the mouse
pick-ups had collapsed to a handful a day and my typing speed went *up*,
because the hand never left the keyboard long enough to forget where it
lives.

\`\`\`text
mouse pick-ups per hour : 23 -> 2
wrist complaints        : 1/day -> 0
productivity            : unknowable, as always
\`\`\`

## the honest part

I still pull the mouse out for image work. A pixel is a coordinate, not
a word, and the keyboard is a *language* tool. The opinion is not "the
mouse is bad". The opinion is that the mouse should feel like a lane
change — deliberate, occasional — instead of the road.

> Your hand has a home. Visit less, return faster.`,
  },
  {
    slug: "markdown-is-my-database",
    file: "markdown-is-my-database.md",
    title: "markdown is my database",
    date: "2025-10-05",
    tags: ["writing", "cli"],
    minutes: 3,
    md: `This blog has no admin panel. It is a directory of markdown files and
a shell. I keep waiting for this to become a problem. It keeps not
becoming one.

## the whole stack

\`\`\`sh
$ ls posts/
in-praise-of-the-blinking-cursor.md
markdown-is-my-database.md
the-crt-is-a-design-system.md

$ grep -rl "retro" posts/ | wc -l
4
\`\`\`

That \`grep\` is a query engine. \`head\` is a CMS. \`git log\` is an
audit history no dashboard has ever matched. Backups are \`git push\`
and migrations are a thing that happens to other people.

## the inquiries I actually run

- "which posts mention the cursor?" — \`grep -l cursor posts/*.md\`
- "what did I write in October?" — \`ls -la posts/ | grep oct\`
- "am I repeating myself?" — \`wc -w posts/*.md\` and honesty.

Every headless CMS I have adopted has eventually demanded more from me
than it returned: a schema to babysit, a UI to fight, an export format
that nobody else can parse. Plain text has no export step. Plain text
*is* the export.

## the honest limit

Full-text search across a directory is not a database. If I ever need
joins over my feelings, I will reconsider. Until then:

> The best schema is the one you can read with \`cat\`.`,
  },
  {
    slug: "letters-from-a-phosphor-screen",
    file: "letters-from-a-phosphor-screen.md",
    title: "letters from a phosphor screen",
    date: "2025-09-21",
    tags: ["writing", "retro"],
    minutes: 3,
    md: `The terminal in my grandfather's basement had no network. It had a
phone coupler he never used, a green screen, and a desk that smelled of
solder and winter.

## what it was for

Nobody in the family could say. The software booted to a prompt and
waited. He typed letters to no one — inventories, weather, the
occasional argument with an insurance company, copied over from paper
just to see the words *stand up*.

> Words on paper lie flat. Words on phosphor stand up and glow.

## what I do with it now

It is in my office. It boots. I keep a text file open on it most
mornings — a single green window onto nothing networked. I write the
first paragraph of whatever I am working on there, because a machine
that cannot refresh a feed cannot interrupt a thought.

## the inheritance

He left me the terminal, two boxes of punch cards ("ornaments, now"),
and one opinion, stated in his handwriting on the inside of the
cabinet:

\`\`\`text
a screen you can think in front of
is worth ten screens you can merely look at.
\`\`\`

I have bought a lot of screens since. The count checks out.`,
  },
];

export function postByFile(file: string): Post | undefined {
  const f = file.replace(/\.md$/, "") + ".md";
  return POSTS.find((p) => p.file === f);
}
