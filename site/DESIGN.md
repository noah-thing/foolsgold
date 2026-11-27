Fool's Gold has a real sandbox and an identical twin, and only the switchboard knows which one an attacker is in. The site keeps that split: cool cobalt for the real side, heat (coral, crimson, magenta, white-hot) for the twin. Every colour, motif and layout here comes from Noah's references in `fools-gold-refs/design/`, and nothing comes from `web/`.

## Palette

Sampled from the reference images: a hue-bucket median over saturated pixels, or a box average for flat grounds.

| Token | Hex | Source | Use |
|---|---|---|---|
| `--ink` | `#0e0f13` | 20, 21, 22 ground | Dark panels, body text |
| `--paper` | `#f4f3ef` | 21 paper half | Page ground |
| `--mist` | `#d3dae4` | 22 lower field | Quiet panels |
| `--cobalt` | `#1427dc` | 10 plane body | Primary button, the real side, links |
| `--field` | `#0226d4` | 12 sky | Full-bleed cobalt sections |
| `--ultra` | `#0c09cb` | 10 deepest blue | Dot shadows |
| `--signal` | `#3151ff` | 21 lit squares | Accent cells in dot figures |
| `--lavender` | `#b9c0ff` | 21 dots | Cool dots on ink |
| `--coral` | `#e16555` | 10 hot edge | The twin |
| `--crimson` | `#d23b55` | 10 mid burn | Flagged judge bars |
| `--magenta` | `#a91b4c` | 10 deep burn | Heat shadows |
| `--teal` | `#18ccbe` | 14 helix | Verified, on ink |
| `--lime` | `#bbf85a` | 14 rungs (16 `#9efa64`) | A won code, on ink |
| `--cobalt-hi`, `--coral-lo`, `--verified-lo` | `#7d8bff`, `#b8402f`, `#0a7a62` | Derived from the above | Text that passes AA on ink or paper |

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

## From the references

Three observations per image (type or scale, layout or spacing, colour or texture), then what the site takes and where.

| Ref | Observations | Taken, and where |
|---|---|---|
| 10 plane | Dot-matrix display headline about 2.5 times the body size. Split frame: type on the left half, the object bleeding off the right. Cobalt burning into coral with white-hot cores, stat boxes with bracket corners | The palette; heat dots for the twin in the readings figure; bracket corners on buttons and stat tiles; boxed callouts with leader lines |
| 11 iris | Big grotesk with one bracketed word, set tight. Paper left half, framed media right with HUD strips above and below. Film grain and halftone on the photo, barcode on a spec plate | HUD strips on dark panels; the proof plate with a barcode drawn from the real hash; grain on photography |
| 12 aura6 | Centred headline, a small bracketed eyebrow above it. Data boxes on a dashed path across the lower half. Saturated cobalt fading to coral, diagonal hatching | The cobalt pipeline section with hatching; dashed leaders; bracketed eyebrows like `[ FG-02 · The loop ]` |
| 13 frozen | Pixel headline at about 11 percent of the viewport width. Object breaks through the type, tags scattered on grid lines, card bottom right. Grid paper, one blue button and one ghost button | Grid paper; Doto display type; the primary and ghost button pair; small annotation tags; the proof card |
| 14 dna | Clean white grotesk in caps, bottom left. Bracketed code top left. Teal and lime glow on black | Teal for verified states; lime for a won code on ink |
| 15 frog | Mono key-value table with hairlines, right-aligned values. Big headline top left, table top right. Thin reticle rings | The spec table on replay and `/how` headers |
| 16 eye | One centred sentence in a light grotesk. Corner codes at both top corners. Teal rim glow on black | Corner codes on page heads; restraint on ink sections |
| 17 word field | Small mono caps words packed edge to edge. Highlighted word boxes form a figure. Cobalt on cobalt | The word field behind the `/claim` reveal, where lit words spell TWIN |
| 18 pixel | Numbered nodes 01 to 04 on one line. A photo breaking into square blocks. Fine dot grid on white | Numbered pipeline nodes; the pixel strip on the switch bar in replays |
| 19 halftone | No type in the field. Dots grow from top to bottom. Cobalt through violet into white | The halftone band where the cobalt section turns coral |
| 20 byanat | Serif headline bottom left, mono corner labels. One isometric object centred, lots of air. Line art on black, one unit glowing | The isometric sandbox pair on `/how`, the twin glowing coral |
| 21 byanat | Large serif on paper, hairline key-value rows below. Paper and ink split. Dot figure of squares and dots with value tags | The readings figure ("Watch it work"); hairline key-value rows for containment |
| 22 mv2 | Giant grotesk at full width. Mono caps text in two columns. Flat blue-grey field under a dark band | Mono caps detail lines; the mist tone |
| 23 unv | Small, calm body text. A full-width banner over a centred column. ASCII glyphs from violet to coral, fading into off-white | The ASCII band above the footer on `/` |
| 25 lama | Giant grotesk top left. Flat single-colour field. Halftone rings form a figure | Flat cobalt fields and the halftone language |
| 26 nelson | Centred headline under a framed full-bleed image. Social proof eyebrow, a strip of logos. Tabs over text and a 2x2 list, with an image card holding a live widget | The page order: hero, live eyebrow, stack strip, then tabs with a live widget card |
| 27 qredible | Real product UI inside a blue hero. Logo row on the hero image. Node cards joined by connectors | Live product UI inside sections; pipeline node cards |

## Hero

Five references define it: 13, 10, 12, 11 and the new 33 in `design/hero/`. All five follow one structure: a short headline, one or two lines of plain subtext, two buttons, one crafted image that sets the mood, and a few tiny technical tags. The image carries atmosphere and does no explaining.

Four options are in review, switchable with `/?hero=1` to `4`, and `/` shows hero 3 until the team picks:

| Option | Layout from | Image |
|---|---|---|
| 1 | 33, 26: framed photo, centred copy below | Film-grain sky with one quiet tear onto its dotted twin |
| 2 | 13: grid paper, giant type, object breaking through, card bottom right | Glass cast of a pyrite crystal with real dispersion |
| 3 | 10: dark split, type left, object bleeding off the right | Pyrite crystal drawn in cobalt-to-coral dots |
| 4 | 11: paper left, framed grainy photo right with HUD strips | Pyrite floating in a cobalt sky |

Pyrite is the mineral called fool's gold: the thing that looks valuable and is not. Codex made the images, and each prompt sits next to its master in `site/src/assets/hero/`. Annotations follow 10, 12 and 13: small mono, a hairline box, a hairline leader ending in a tick on the exact point.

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
