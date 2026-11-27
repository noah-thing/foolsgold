# Site design direction

The site tells one story: two machines look the same, and only one of them is real. Cool cobalt marks the real sandbox, which stays verified and untouched. Heat marks the twin, the one that burns while the attacker works on it. Gold appears in two places only, the chest mark and the fake prize the attacker walks away with.

## Palette

Sampled from Noah's references with a hue-bucket median over saturated pixels.

| Token | Hex | Source | Use |
|---|---|---|---|
| `--ink` | `#0b0b0d` | 10, ground (`#131313` to `#000`) | Dark panels, body text on paper |
| `--paper` | `#f4f4f1` | 13, grid paper (`#fbfbfb`, warmed) | Page ground |
| `--cobalt` | `#1427dc` | 10, plane body | Primary button, real machine, links on paper |
| `--field` | `#0226d4` | 12, sky field | Full-bleed pipeline section |
| `--ultra` | `#0c09cb` | 10, deepest blue | Particle shadows, hatching |
| `--cobalt-hi` | `#7d8bff` | derived from `--cobalt` | Cobalt text on ink (6.7:1) |
| `--coral` | `#e16555` | 10, hot edge | Twin machine, switch, heat |
| `--crimson` | `#d23b55` | 10, mid burn | Judge bars over threshold |
| `--magenta` | `#a91b4c` | 10, deep burn | Heat shadows |
| `--coral-lo` | `#b8402f` | derived from `--coral` | Coral text on paper (5:1) |
| `--teal` | `#18ccbe` | 14, helix | "Verified" on ink |
| `--lime` | `#bbf85a` | 14, rungs (16: `#9efa64`) | "Untouched" hash, sparingly |
| `--gold` | `#f8b05c` | `.github/readme/icon.png` | Chest and fake prize only |

Real and twin never rely on colour alone. Real is solid and labelled REAL, the twin is hatched and labelled TWIN.

## Type

| Role | Face | Size |
|---|---|---|
| Display | Doto, weight 900, ROND 100 (OFL) | `clamp(64px, 11vw, 188px)`, line height 0.86 |
| Headings | Hanken Grotesk 600 (OFL) | 64 / 44 / 28 |
| Body | Hanken Grotesk 400 | 18 on 28, 16 on 24 at phone width |
| Labels, tables | Geist Mono 500 (OFL) | 12 caps with 0.08em tracking, 14 in tables |

Doto is a round-dot LED matrix, so the headline reads as the same material as the particle chest. Self-hosted through fontsource.

## Grid and space

12 columns, 1360 max width, 24 gutter, 32 side margin (16 at 390). Spacing steps by 8. Sections sit 128 apart on desktop and 72 on phones. Hairlines are 1px, and 2px in stage mode. Paper carries a 24px grid at 6% ink. Corners are square everywhere, with bracket corners on buttons and cards.

## Motifs

- Dot-matrix particle chests on an ink panel, real in cobalt and the twin in heat. Real numbers sit in boxed callouts with leader lines.
- HUD strips across the top and bottom of every framed panel, written from live state: `>>>> REAL · VERIFIED → HASH 9C41E0B7 ‹‹‹‹`.
- A spec plate made of labels, a barcode drawn from the latest verify hash, stats and a stamp.
- Node pipeline cards joined by dashed leaders, fed by a real attempt.
- Mono key-value rows with hairlines for anything factual.
- Accents stay at the edges of sections and never sit under body text: a word field of DECOY, TWIN, SWITCH and VERIFY with highlighted cells tracing the chest, a halftone band where cobalt burns into coral, and an ASCII gradient that dissolves into paper above the footer.

## Motion

One moving thing per screen. The chests turn at 0.12 rad/s and the twin flickers when a switch lands. UI transitions run 160 to 220 ms ease-out with a small rise. Numbers change in place without rolling. Canvases pause offscreen and in hidden tabs. Under `prefers-reduced-motion` every canvas draws one still frame.

## Pages

| Path | Job |
|---|---|
| `/` | What it is, how it works, live proof, one button to play |
| `/play` | Rules in three steps, channel, starter attacks, editor, Rob it, then the live attempt |
| `/a/:id` | Live and finished replay: commands, judge bars, the switch, verify, destroy |
| `/claim` | Paste a code and learn which chest it came from |
| `/board` | Leaderboard, `?stage=1` for the projector |
| `/how` | Architecture for judges: Vultr products, the three walls, the containment checklist |

## From the references

| Ref | What the site takes | Where |
|---|---|---|
| 10 plane | Ink ground, cobalt burning into coral and magenta with white cores, dot-matrix headline, boxed callouts with leader lines, bracket buttons, faint isometric lines, a row of stat boxes | Hero panel chests, callouts, buttons, `/how` drawing, stat row |
| 11 iris | Light grid paper on the left, framed media panel on the right, HUD strips top and bottom, the spec plate with barcode and stamps | Hero layout, every framed panel, proof plate |
| 12 aura6 | Saturated cobalt field fading to coral, diagonal hatching, centred headline, bracketed eyebrow, data boxes on a dashed path | "How it works" section, twin hatching, eyebrows |
| 13 frozen | Grid paper, giant pixel headline, an object breaking through the type, scattered annotation tags, a proof card with a code, plain blue CTA and ghost button | The hero composition and the proof card |
| 14 dna | Teal and lime glowing on ink, `[ SN-06 · GENETIC ]` style codes | Verified states, section codes like `[ FG-03 · SWITCH ]` |
| 15 frog | Mono key-value table with hairlines, thin reticle rings | Attempt header on `/a/:id`, reticle on the switch node |
| 16 eye | Teal edge glow, quiet corner labels `// LIGHT IN -> DATA OUT` | Corner labels on panels, the real chest's rim colour |
| 17 word field | Cobalt words with highlighted boxes forming a shape | Word field behind the `/claim` reveal |
| 18 pixel | Image breaking into pixel blocks over a dotted grid, numbered nodes | The switch moment on `/a/:id`, numbered pipeline nodes |
| 19 halftone | Halftone dot gradient | Band where the cobalt field turns to coral |
| 20 byanat | Isometric line hardware with one glowing part | `/how`: two sandboxes in line art, the twin glowing |
| 21 byanat | Paper and ink split, hairline key-value rows, mono corner labels | Containment checklist |
| 22 mv2 | Giant type over a flat field, mono caps columns | Closing band before the footer |
| 23 unv | ASCII gradient dissolving into a calm page | Footer band, cobalt to coral |
| 25 lama | Flat single colour field with a halftone figure | Closing CTA band with a halftone chest |
| 26 nelson | Framed full-bleed hero, centred headline below, social proof eyebrow, logo strip, tabs with a 2x2 list and a card holding a live widget | Landing order: hero, live proof line, stack strip, audience tabs |
| 27 qredible | Real product UI inside a saturated blue section, pipeline node cards | Live replay widget inside the cobalt field, node cards |

Every reference is used. From 26 the site keeps the layout and drops the photo collage, since a stock photo says nothing about sandboxes.
