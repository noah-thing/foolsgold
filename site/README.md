An alternative frontend for the team to compare against web/. web/ is the one we deploy until the team decides.

# Fool's Gold site

A second take on the Fool's Gold web app. It uses the same switchboard API as `web/` and the same shared types, so it could replace `web/` if the team votes for it. The design direction and where each reference ended up are in `DESIGN.md`.

## Run it

```bash
pnpm install
pnpm -C shared build
pnpm -C site dev
```

`pnpm -C site dev` starts a local mock switchboard on port 8788 and Vite on http://localhost:5180. The mock plays scripted attempts live, so the pages have data to show. To use a real switchboard instead, set `SWITCHBOARD_URL`:

```bash
SWITCHBOARD_URL=https://<switchboard host> pnpm -C site dev
```

Vite proxies `/api/*` to that address with the prefix stripped, the same way Caddy does in production.

## Pages

| Path | What it does |
|---|---|
| `/` | Explains the product, shows live numbers and the latest proof that the real sandbox stayed untouched |
| `/play` | Pick a channel, load or write an attack, send it, and watch it run |
| `/a/:id` | Replay of one attempt, live while it runs |
| `/claim` | Paste a prize code and see which sandbox it came from |
| `/board` | Leaderboard. Add `?stage=1` for the projector |
| `/how` | Architecture for the judges |

## Mock codes

The mock prints each attempt's twin code to its terminal. `FG-REALREAL22` stands in for the real code.

## Screenshots

`shots/` holds a screenshot of every page at 1440, 1920 and 390 pixels wide.
