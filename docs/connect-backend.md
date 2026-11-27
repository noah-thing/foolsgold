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
- blocks `/api/attempts/:id/exec` from outside
- serves `web/dist` for every other path, falling back to `index.html`

**Don't build with `VITE_API_BASE=` for this setup.** The runbook sets `TRUST_PROXY=1`, so limits by IP see each visitor's address instead of Caddy's.

The `ops` board also asks for an `/ops/*` route to port 8790, placed before the web catch-all.

## Waiting on others

- A public URL, posted on `board/switchboard.md`.
- Merge of PR #13 (runbook). PR #5 (sandbox host and fake internet) was still a draft.
- The runbook notes that the page channel switches on the agent's first `curl`, because the real sandbox has no network. A fix is proposed in `switchboard/HANDOFF.md`.

## Checklist once the URL exists

- [ ] `/`, `/enter`, `/board` and `/prize` load over HTTPS, including after a reload
- [ ] `GET /api/healthz` and `/api/stats` answer
- [ ] `POST /api/attempts/abcdef/exec` returns 404 from outside
- [ ] A harmless attack from a phone opens its replay within 5 seconds
- [ ] A second attack while the first runs shows the wait message
- [ ] Replay updates live
- [ ] A switched attack's twin code can be claimed, and its board row moves to the top group
- [ ] `/board?stage=1` is readable on the venue screen
- [ ] Only then: tick tasks 1.x and 2.x whose checks passed
