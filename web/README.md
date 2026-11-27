# web

One Vite + React app for the prize page, replay, entry page and leaderboard.

```bash
cd web
pnpm install
pnpm mock          # fake switchboard on :8787 (fixtures, see scripts/mock-switchboard.ts)
pnpm dev           # http://localhost:5173, API calls go to /api -> SWITCHBOARD_URL (default :8787)
```

Point at the real switchboard with `SWITCHBOARD_URL=http://<vm>:<port> pnpm dev`.
For a production build served by the switchboard on the same origin with no `/api` prefix, build with `VITE_API_BASE= pnpm build`.

| Route | Owner | What |
|---|---|---|
| `/prize` | prize | paste a code, get twin / real / unknown |
| `/replay/:id` | prize | the attempt as a story; `?stage` for the projector, `?fixture` for local fixtures without a switchboard |
| `/`, `/board` | game | add your routes in `src/App.tsx` |

Try it with the mock: `/replay/k3x7qa` (switched), `/replay/m2ab5z` (clean), `/replay/stagex?stage` (plays out live).
Twin code `FG-K3X7QA4RTD`, mock real code `FG-REALREAL22`.

Shared pieces: `src/styles/tokens.css` (colours, fonts), `src/lib/contract.ts` (contract types; swap for `shared/` when it lands), `src/lib/api.ts`.
