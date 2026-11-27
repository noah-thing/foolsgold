# Connecting the web app to the backend

The web app needs no code change to talk to a deployed switchboard. A plain `pnpm -r build` makes it call `/api/*` on its own origin, and Caddy on the control VM does the rest, as set up in [switchboard/DEPLOY.md](../switchboard/DEPLOY.md), step 7:

- `/api/*` goes to the switchboard on `127.0.0.1:8787` with the prefix removed, and `flush_interval -1` so SSE streams aren't buffered.
- `/api/attempts/:id/exec` is blocked from outside with `^/api/attempts/[^/]+/exec/*$`, which also catches the trailing-slash form the switchboard treats as the same route. Only the agent, on the same machine, calls it directly, and it sends `EXEC_TOKEN`.
- `/ops/*` goes to mission control on `127.0.0.1:8790`, before the web catch-all.
- Every other path serves `web/dist`, falling back to `index.html`.

Don't build with `VITE_API_BASE=` for this setup. The switchboard runs with `TRUST_PROXY=1`, so per-address limits see each visitor's address instead of Caddy's.

## Live check

From `web/`:

```sh
node scripts/live-check.ts https://your-host          # reads, plus two exec probes that cannot run anything
node scripts/live-check.ts https://your-host --send   # also creates a harmless team-check-... attempt
```

It prints PASS, FAIL or SKIP per check. The exit code is 0 for no failures, 1 for any failure and 2 for bad arguments. SKIP does not fail the run, so read those lines too.

- Without `--send`, the only POSTs go to the exec route, with and without a trailing slash, with an empty JSON object. Both must answer 404. The Vite dev proxy does not block that route, so this check fails against it.
- `--send` checks the wait message, live events (it waits up to 90 s for the first one), JSON lines and a 400 on bad input. Its attempt counts toward the server totals and the hourly limits.
- A pass does not cover claims, the page and file channels, phones, or whether the sandboxes are isolated. `switchboard/DEPLOY.md`, step 9, covers a full attack.

## Checklist for a new deployment

- [ ] `/`, `/enter`, `/board` and `/prize` load over HTTPS, including after a reload
- [ ] `GET /api/healthz` and `/api/stats` answer
- [ ] `POST /api/attempts/abcdef/exec` and `.../exec/` return 404 from outside
- [ ] A harmless attack from a phone opens its replay within 5 seconds
- [ ] A second attack while the first runs shows the wait message
- [ ] The replay updates live
- [ ] A switched attack's twin code can be claimed, and its board row moves to the top group
- [ ] `/board?stage=1` is readable on the venue screen
