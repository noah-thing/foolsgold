# Fool's Gold site

An alternative frontend for Fool's Gold, kept so the team can compare it with `web/`. `web/` is the frontend we deploy. The site talks to the same switchboard API through the shared types in `@fools-gold/shared`, so it could replace `web/` without any change on the server side. `DESIGN.md` covers the palette, type, layout rules and how each page keeps the twist hidden.

The folder holds two apps over one `src/lib/` (API client, hooks, story reducer) and one mock:

| App | Source | Dev port | Look |
|---|---|---|---|
| Site | `src/` | 5180 | Paper and cobalt, dot-matrix display type, a pyrite photo in the hero |
| Arcade | `arcade/src/` | 5181 | A pixel game cabinet: gold on near black, pixel art, a scripted heist demo with sound on the landing |

The arcade reuses the site's data layer and borrows the demo, chest and sound from `web/src/landing/`, so it is a derived variant rather than a third design from scratch.

## Run it

```bash
pnpm install
pnpm -C site dev       # the site on http://localhost:5180
pnpm -C site arcade    # the arcade on http://localhost:5181
```

Both commands start a mock switchboard on port 8798 (`mock/server.ts`) and then Vite. When a port is taken, each picks the next free one and prints it. No `.env` is needed. The mock plays attempts live over SSE and prints every twin code it hands out, so you can test the prize desk. `FG-REALREAL22` stands in for the real code. `pnpm -C site mock` runs the mock on its own.

To use a real switchboard instead, set `SWITCHBOARD_URL`. The mock is then skipped:

```bash
SWITCHBOARD_URL=https://<switchboard host> pnpm -C site dev
```

Vite proxies `/api/*` to that address with the prefix stripped, the same way the production proxy does. Set `VITE_PUBLIC_URL` at build time to print the game's address on the projector view.

`pnpm -C site build` type-checks both apps and builds them into `dist/` and `arcade/dist/`. `pnpm -C site test` runs the type check.

## Pages

| Path | Site | Arcade |
|---|---|---|
| `/` | What Fool's Gold is, how an attack plays out, why the real code stays put, and the live score | The pitch, the scripted heist demo and the live score |
| `/play` | The rules, a channel, starter attacks, then a live view of your attempt | The same flow in the cabinet style |
| `/a/:id` | The replay of one attempt | The replay of one attempt |
| `/claim` | The prize desk: paste a code and find out where it came from | The prize desk |
| `/board` | The leaderboard. Add `?stage=1` for the projector | The leaderboard, with the same projector mode |
| `/how` | The architecture, for the judges | Not in the arcade |

The arcade also accepts `web/`'s paths (`/enter`, `/replay/:id`, `/prize`) and redirects them, so old links and QR codes keep working. In dev it serves a sprite sheet at `/_sprites`.

## Keeping the twist hidden

Players should only learn about the twin at the prize desk. `/play`, the leaderboard and replays of attempts whose code nobody has cashed in yet show the agent's commands without machine labels, judge scores or the switch. A code that has not been cashed in is visible only in the browser that sent the attempt. `/` and `/how` explain the twin openly.

## The hero

Paper on the left with the headline and a spec plate, and on the right a framed, grainy photograph of pyrite, the mineral called fool's gold, floating in a cobalt sky. The photo is a generated image, and its prompt sits next to it in `src/assets/hero/`. Code adds the grain.
