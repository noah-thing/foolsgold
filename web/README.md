# web

The site players use: a Vite + React app that talks to the switchboard's HTTP API. It explains the game, takes an attack, ranks every attempt, checks prize codes and replays each attempt as a story.

## Routes

| Route | What it does |
|---|---|
| `/` | Landing page: what the game is and how an attack plays out |
| `/enter` | Write an attack (nickname, channel, payload) and send it to the agent |
| `/board` | Leaderboard of finished and running attempts; `?stage=1` is the projector layout |
| `/prize` | Paste a code and learn whether it came from the twin or the real machine |
| `/replay/:id` | One attempt as a story; `?stage` for the projector, `?fixture` to read local fixtures with no switchboard |

## Run it

```bash
pnpm install          # from the repo root
cd web
pnpm mock             # stand-in switchboard on :8787, built from the replay fixtures
pnpm dev              # http://localhost:5173 in a second terminal
```

The dev server proxies `/api/*` to `SWITCHBOARD_URL` (default `http://localhost:8787`) with the prefix removed. To use the real switchboard instead of the mock, run `SWITCHBOARD_URL=http://<host>:8787 pnpm dev`. `pnpm dev:mock` starts both in one terminal on macOS and Linux, but Ctrl-C leaves the mock running.

The mock serves the board, the prize desk and the replays. It has no `POST /attempts`, so sending an attack from `/enter` needs the real switchboard.

Things to try against the mock:

- `/replay/k3x7qa` is a switched attempt, `/replay/m2ab5z` a clean one, and `/replay/stagex?stage` plays out live, one event every 1.2 s.
- On `/prize`, `FG-K3X7QA4RTD` is a twin code and `FG-REALREAL22` the real one (change it with `MOCK_REAL_CODE`).

## Test

```bash
pnpm test             # node --test on src/**/*.test.ts and scripts/*.test.ts
pnpm typecheck
pnpm build            # typecheck, then a production build in dist/
```

The tests run on Node's built-in runner (Node 22.18 or later runs the `.ts` files directly) and cover the pure modules: attack validation and submission, seats, the file channel, board ranking, the replay story and follow-ups, and the scripts below.

## Scripts

Each one takes the base URL of a running game, for example `https://your-host`.

| Command | What it does |
|---|---|
| `node scripts/live-check.ts <url> [--send]` | Checks a deployed game from outside and prints PASS, FAIL or SKIP per check. `--send` also creates one harmless `team-check-` attempt. |
| `node scripts/numbers.ts <url> [--out <file>]` | Read-only snapshot of the game's numbers as Markdown |
| `node scripts/seed-attacks.ts <url> [--page-url <url>] [--send]` | Three team attacks, one per channel, so the board is not empty at opening. Without `--send` it only prints them. |

## Deploy

The production build is plain `pnpm -r build` from the repo root. On the game host, Caddy serves `web/dist` for every page path with a fallback to `index.html`, and sends `/api/*` to the switchboard with the prefix removed. The full runbook is `switchboard/DEPLOY.md`.

`VITE_API_BASE` sets the API prefix at build time (default `/api`). Build with `VITE_API_BASE=` only when the switchboard itself serves the app on the same origin with no prefix.

## Layout

- `src/lib/api.ts` holds the switchboard calls shared across pages; `src/lib/contract.ts` re-exports the contract types from `@fools-gold/shared`.
- `src/styles/` has the colours and fonts for the prize and replay pages. The landing, entry and board pages carry their own stylesheets next to their components.
- `src/replay/fixtures/` feeds both `?fixture` and the mock switchboard.
