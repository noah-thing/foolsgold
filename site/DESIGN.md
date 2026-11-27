# Site design

Fool's Gold has a real sandbox and an identical twin, and only the switchboard knows which one an attacker is in. The site keeps that split: cool cobalt for the real side, heat (coral, crimson, magenta, white-hot) for the twin. The palette, motifs and layouts come from a design brief built on a set of reference images, which are not in this repo.

## Palette

Sampled from the reference images with a hue-bucket median over saturated pixels, or a box average for flat grounds.

| Token | Hex | Use |
|---|---|---|
| `--ink` | `#0e0f13` | Dark panels, body text |
| `--paper` | `#f4f3ef` | Page ground |
| `--mist` | `#d3dae4` | Quiet panels |
| `--cobalt` | `#1427dc` | Primary button, the real side, links |
| `--field` | `#0226d4` | Full-bleed cobalt sections |
| `--ultra` | `#0c09cb` | Dot shadows |
| `--signal` | `#3151ff` | Accent cells in dot figures |
| `--lavender` | `#b9c0ff` | Cool dots on ink |
| `--coral` | `#e16555` | The twin |
| `--crimson` | `#d23b55` | Flagged judge bars |
| `--magenta` | `#a91b4c` | Heat shadows |
| `--teal` | `#18ccbe` | Verified, on ink |
| `--lime` | `#bbf85a` | A won code, on ink |
| `--cobalt-hi`, `--coral-lo`, `--verified-lo` | `#7d8bff`, `#b8402f`, `#0a7a62` | Text that passes AA on ink or paper |

Real and twin never rely on colour alone. The real side is solid and labelled, and the twin is hatched and labelled.

## Type

| Role | Face | Rule |
|---|---|---|
| Display | Doto 800 to 900, ROND 100 | One to three words, or numerals. Never a sentence |
| Text | Hanken Grotesk | Headings at 60, 44 and 28; body 18 on 28, 16 at phone width |
| Labels | Geist Mono | 11 to 12 caps with 0.08em tracking, 14 in tables |

## Grid, space, motion

- 12 columns, 1360 max width, 24 gutter, 32 side margin (16 at 390). Spacing on an 8 px base. Sections sit 96 to 128 apart.
- Hairlines are 1 px, bracket corners mark buttons and cards, and paper carries a 24 px grid at 6 percent ink.
- One moving thing per screen, slow and quiet. Canvases pause off screen and draw one still frame under `prefers-reduced-motion`.

## The twist stays hidden

Players come from the QR code straight to `/play`, which says "steal the prize code" and explains the rules without mentioning the twin or the switch. The live view on `/play` is neutral: no machine labels, no switch, no judge scores, and the code shows as "the prize code". The leaderboard shows "Finished" until a code is cashed in. A replay shows the judge and the switch only after its code is cashed in, and only the attacker's own browser sees an uncashed code. `/` and `/how` explain the twin openly, for judges. The raw event stream still names the machine, so full secrecy needs a contract change.

## Motifs and where they live

| Motif | Where |
|---|---|
| Heat dots, cobalt burning into coral | The twin inside the tear band |
| Bracket corners | Buttons, stat tiles, cards |
| Bracketed eyebrows like `[ FG-02 · The loop ]` | Section heads |
| Boxed callouts with hairline leaders ending in a tick | Annotations across the site |
| Spec plate with a barcode drawn from the hash | The hero and the real-sandbox check card |
| Cobalt field with diagonal hatching and dashed leaders | The pipeline section on `/` |
| Grid paper, one solid and one ghost button | Paper sections |
| Teal on ink | Verified states |
| Lime on ink | A won code |
| Mono key-value table with hairlines and right-aligned values | Replays and the `/how` headers |
| Corner codes | Page heads |
| A field of small mono words, some lit | Behind the `/claim` reveal, where the lit words spell TWIN |
| Numbered nodes 01 to 04, a strip of square pixels | The pipeline, and the switch bar in replays |
| Halftone dots growing down the band | Where the cobalt section turns coral |
| Isometric sandbox pair, the twin glowing coral | `/how` |
| Dot meters beside hairline key-value rows | The judge table in "Watch it work" |
| A film sky torn open onto its dotted twin | The tear band on `/` |
| ASCII glyphs from violet to coral | The band above the footer on `/` |
| Live product UI inside sections | Live widget cards on `/` |

## Hero

A short headline, one sentence of plain subtext, two buttons, one crafted image that sets the mood, and a few small technical labels. The image carries atmosphere and does no explaining; the sections below explain.

Grid paper on the left holds "Steal the [code]." in the grotesk, the sentence, the two buttons and a spec plate. On the right sits a framed photograph with HUD strips above and below. The photo is pyrite, the mineral called fool's gold, floating in a cobalt sky. It is a generated image from the prompt in `src/assets/hero/sky-pyrite.prompt.md`, and code adds the grain. These are the only HUD strips on the site.

## Checklist before every milestone

- One type scale, one 8 px spacing scale, one grid with even gutters, and aligned edges.
- The display face only for 1 to 3 words or numerals.
- At most two accent colours per viewport, and no decoration without a meaning.
- Every label and number is true. Empty, loading and error states are real.
- Focus states, no layout shift, no overflow at 390 px, and a reduced-motion path.
- None of the banned tells: a serif italic accent word, a coloured accent word, a mono ticker with a live dot, rows of icon cards, gradient blobs, emoji.

## Pages

| Path | Job |
|---|---|
| `/` | What it is, how it works and why it is safe, with live proof |
| `/play` | Rules, channel, starter attacks, house rules, one button, then the neutral live view |
| `/a/:id` | Replay, neutral until the code is cashed in |
| `/claim` | The prize desk and the reveal |
| `/board` | Leaderboard, `?stage=1` for the projector |
| `/how` | Architecture for judges |
