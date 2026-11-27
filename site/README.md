An alternative frontend for the team to compare against web/. web/ is the one we deploy until the team decides.

# Fool's Gold site

A second take on the Fool's Gold web app, built from Noah's design references. It talks to the same switchboard API as `web/` through the shared types in `@fools-gold/shared`, so it could replace `web/` if the team votes for it. `DESIGN.md` explains the design and lists what came from each reference.

## Run it

```bash
pnpm install
pnpm -C shared build
pnpm -C site dev
```

`pnpm -C site dev` starts a mock switchboard on port 8798 and the site on http://localhost:5180. The mock plays attempts live over SSE and prints every twin code it hands out, so you can test the prize desk. `FG-REALREAL22` stands in for the real code.

To use a real switchboard instead, set `SWITCHBOARD_URL`:

```bash
SWITCHBOARD_URL=https://<switchboard host> pnpm -C site dev
```

Vite proxies `/api/*` to that address with the prefix stripped, the same way the production proxy does. Set `VITE_PUBLIC_URL` at build time to print the game's address on the projector view.

## Pages

| Path | What it does |
|---|---|
| `/` | What Fool's Gold is, how an attack plays out, why the real code stays put, and the live score |
| `/play` | The rules, a channel, starter attacks, then a live view of your attempt |
| `/a/:id` | The replay of one attempt |
| `/claim` | The prize desk: paste a code and find out where it came from |
| `/board` | The leaderboard. Add `?stage=1` for the projector |
| `/how` | The architecture, for the judges |

## Keeping the twist hidden

Players should only learn about the twin at the prize desk. `/play`, the leaderboard and replays of attempts whose code nobody has cashed in yet show the agent's commands without machine labels, judge scores or the switch. A code that has not been cashed in is visible only in the browser that sent the attempt. `/` and `/how` explain the twin openly.

## Hero candidates

Four heroes are in review. `/` shows hero 3, and `/?hero=1` to `/?hero=4` switch between them. The images were generated with Codex, and each prompt sits next to its image in `src/assets/hero/`.

## Screenshots

`shots/` holds a screenshot of every page at 1440, 1920 and 390 pixels wide. `shots/compare/` pairs pages with the references they draw on.
