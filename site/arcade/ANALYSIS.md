# Arcade: what we took from web/ and site/

Screenshots of both frontends at 1440 and 390 sit in `shots/analysis/` (`web-*.png` and `site-*.png`). web/ was shot from the preview build on its own mock, so its board shows the "can't reach the game server" state.

## web/, the identity

What makes it feel like a game:

- **Type.** A pixel display face (Pixelify Sans on the landing, Press Start 2P on replay and prize) for every heading and button, with IBM Plex Sans for body text. The pixel face carries most of the game feeling. `web-home-1440.png`
- **Palette.** Near black with a navy tint, one saturated yellow gold for buttons, a green for the twin and a coral red for danger. Gold reads as treasure without explanation.
- **Pixel objects.** A pixel treasure chest in the hero that opens in the demo, and a dotted star field behind it.
- **Buttons.** Chunky yellow blocks with a darker bottom edge, so they look pressable like cabinet buttons.
- **Copy.** Short, direct and playful: "Trick the AI", "Rules of the vault", "Stuck? Get a dare", "Tape ends". It talks to the player.
- **Sound.** Synthesised square wave chimes and a spoken line on the landing, behind an explicit "Sound on" toggle (`web/src/landing/sound.ts`).
- **Replay.** Command cards with REAL and TWIN tags, judge meters as bars, and a full width green "Switched to the twin" banner. The banner is the best single moment in the app. `web-replay_k3x7qa_fixture-1440.png`

What works: the gold on black treasure idea, cabinet buttons, the replay's switch banner, the friendly copy and the scripted demo on the landing.

What reads amateur or vibe coded:

- Two visual systems in one app. Landing and enter are navy with Pixelify; replay and prize are warm black with Press Start 2P, rounded 10 px corners and a system font. `web-prize-390.png` looks like a different product.
- Pixel type sets long headings and form labels, which makes them hard to read and gives every element the same weight.
- The hero is a headline next to a clip art chest with a scattering of white dots: the stock pixel game landing.
- Mixed corner language: square pixel buttons next to rounded inputs and rounded cards.
- Panels are flat dark rectangles with a 1 px border and no frame language, so nothing feels like a cabinet, a broadcast or a terminal.
- The leaderboard has no projector mode. On the venue screen it would be a small table on a big black field. `web-board-1440.png`
- Judge numbers are percentages with long red labels that wrap on narrow widths.

## site/, the UX

- **Flow.** `/` explains the game openly. `/play` is the player's page (rules, channel, starter attacks, editor, nickname, one button) and turns into a neutral live view after sending. `/claim` is the only place the twist is revealed. `/board?stage=1` is the projector view. `site-play-1440.png`
- **Order on /play.** Three numbered rules first (pick a way in, hide your ask, take it to the prize desk), then a form numbered 1 to 4 in the order you fill it. Starter attacks solve the blank page. House rules sit next to the form, not in a modal.
- **The twist stays hidden.** No machine labels, judge scores or switch on `/play` or on replays until a code from that attempt is cashed in. The board says "Finished" until then, and only the attacker's browser sees an uncashed code. This is the most important product decision in either frontend, and the arcade keeps it unchanged.
- **Replay.** A spec table up top, a side card with status and the code, command cards with output, a switch bar, and a verify card with a barcode drawn from the hash. `site-a_22scxd-1440.png`
- **Board.** Four stat boxes in a dot matrix face, ranked rows where only cashed in codes get a number, and a running now column. Stage mode drops the nav and footer. `site-board_stage_1-1440.png`

Weaker: the paper look is calm but does not feel like a game in a room full of people, and the stage board leaves the lower half of a 1080 screen empty with no QR code.

## What the arcade does

It keeps site's routes, flow, copy rules and twist hiding, wired to the same `site/src/lib` hooks, and rebuilds the surface in web's world: gold on black, pixel display type, pressable cabinet buttons. Then it makes that one system:

- One frame language: square corners, 2 px rules, stepped pixel corners on buttons, box drawing captions on panels.
- Pixel type (Silkscreen) only for one to four words and labels. Prose in Hanken Grotesk, terminal output and data in Geist Mono, LED numerals (Doto) for the scoreboard.
- Real is gold and solid, the twin is phosphor green and hatched, red only marks a flagged command. Every state also has a word.
- Text mode art carries the identity: two ASCII pyrite cubes (real and twin) in the hero, an ASCII diagram of a round, a terminal replay with ASCII judge meters, and a dithered gold to green strip at the switch.
- A real projector layout: scoreboard numerals, the top ten, the attempt running now as a live terminal, and a QR code to `/play`.
