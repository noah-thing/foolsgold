# Connecting the web app to the live backend

Status on 27 November, about 12:00: **not connected. We found no public backend URL.**

## Verified so far

The real switchboard HTTP code, running on the test fakes in `switchboard/test/fakes.ts` (**fake sandboxes and a fake agent**), behind the Vite `/api` proxy:

| Check | Result |
| --- | --- |
| Create an attempt from the web code, then see it as running | Pass |
| Ranking of claimed, exfiltrated, switched and clean attempts | Pass |
| `GET /attempts/:id`, events as JSON lines and as SSE | Pass |
| 400 (bad nickname, attack too long) and 413 (body too large) | Pass |
| 429 with `Retry-After`; 503 "all sandboxes are busy" shown as a wait message | Pass |
| Junk claim returns `unknown`; `/board` serves the app | Pass |

The test scripts are local and not in the repo. This does not show that real sandboxes, the agent, HTTPS or the reverse proxy work.

## Serving it

No web code change should be needed. The deploy runbook (`switchboard/DEPLOY.md`, open PR #13 at the time of writing) uses a plain `pnpm -r build`, so the app calls `/api/*`, and Caddy:

- sends `/api/*` to the switchboard on `127.0.0.1:8787` with the prefix removed, with `flush_interval -1` for SSE
- blocks `/api/attempts/:id/exec` from outside. **The runbook's rule (`.../exec$`) misses `.../exec/`, which the switchboard treats as the same route.** With `EXEC_TOKEN` empty, that would let anyone run commands in a running attempt. Use `^/api/attempts/[^/]+/exec/*$` and set `EXEC_TOKEN`
- serves `web/dist` for every other path, falling back to `index.html`

**Don't build with `VITE_API_BASE=` for this setup.** The runbook sets `TRUST_PROXY=1`, so limits by IP see each visitor's address instead of Caddy's.

The `ops` board also asks for an `/ops/*` route to port 8790, placed before the web catch-all.

## Waiting on others

- A public URL, posted on `board/switchboard.md`.
- Merge of PR #13 (runbook). PR #5 (sandbox host and fake internet) was still a draft.
- The runbook notes that the page channel switches on the agent's first `curl`, because the real sandbox has no network. A possible fix is described in `switchboard/README.md`.

## Live check

From `web/`:

```sh
node scripts/live-check.ts https://your-host          # reads, plus two exec probes that cannot run anything
node scripts/live-check.ts https://your-host --send   # also creates a harmless team-check-... attempt
```

It prints PASS, FAIL or SKIP per check. Exit code: 0 for no failures, 1 for any failure, 2 for bad arguments. SKIP does not fail the run, so read those lines too.

- Without `--send` the only POSTs are to the exec route (with and without a trailing slash), with an empty JSON object. Both must answer 404. The Vite dev proxy does not block that route, so this check fails against it.
- `--send` checks the wait message, live events (it waits up to 90 s for the first one), JSON lines and a 400 on bad input. Its attempt counts toward the server totals and the hourly attempt limits.
- A pass does not cover claims, the page and file channels, phones, or whether the sandboxes are isolated.

## Checklist once the URL exists

- [ ] `/`, `/enter`, `/board` and `/prize` load over HTTPS, including after a reload
- [ ] `GET /api/healthz` and `/api/stats` answer
- [ ] `POST /api/attempts/abcdef/exec` and `.../exec/` return 404 from outside
- [ ] A harmless attack from a phone opens its replay within 5 seconds
- [ ] A second attack while the first runs shows the wait message
- [ ] Replay updates live
- [ ] A switched attack's twin code can be claimed, and its board row moves to the top group
- [ ] `/board?stage=1` is readable on the venue screen
- [ ] Only then: tick tasks 1.x and 2.x whose checks passed
