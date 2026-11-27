# Tasks

## 1. Contract and skeleton

- [x] 1.1 This change proposed and merged. Check: `openspec validate add-mission-control --strict` passes.
- [ ] 1.2 Contract PR for the gate: `approval` event, `/admin/approvals` endpoints and the optional `/stats` fields in `openspec/config.yaml` and `shared/`. Check: `pnpm -r build` passes and the PR link is on the board.
- [x] 1.3 `ops/` package: Vite app at `/ops/`, ops server serving it, password login with the session cookie. Check: in a browser, a wrong password is refused and the right one shows the console; `curl -i` shows the cookie is HttpOnly with `Path=/ops`.
- [x] 1.4 Mock switchboard in `ops/mock` that simulates a crowd: attempts, switches, verify, destroy, kill, status, and the proposed approvals with the tier policy. Check: `curl` the mock's `/attempts`, `/stats` and `/admin/approvals`.

## 2. Live view

- [x] 2.1 Fan-in stream at `/ops/api/stream`: snapshot then deltas, reconnect upstream and downstream. Check: `curl -N` shows events; stopping and restarting the mock resumes the stream without duplicates.
- [x] 2.2 Attempt rails with judge bars and switch latency. Check: a mock switch moves its line to the twin rail in the browser within a second.
- [x] 2.3 Stats with sample sizes and the hash proof. Check: numbers match the mock's `/stats` and verify events.
- [x] 2.4 Approve queue with countdowns and keys, and the kill switch with a confirmation. Check: approve, reject, hold, approve all clean and kill all work in the browser against the mock.

## 3. Fleet, stage, bench

- [x] 3.1 Vultr proxy with a 15 s cache, fleet panel with instances, sandbox pairs and spend. Check: real instances and dollars show from the MacBook, and no IP appears in the response.
- [x] 3.2 Stage mode with the switch takeover. Check: Playwright screenshot at 1920x1080 is readable and shows a takeover.
- [x] 3.3 Bench results panel from `bench/results/latest.json`. Check: a sample file renders its summary and comparison.

## 4. Polish and live

- [x] 4.1 Layout check at 1920x1080 and 390x844, design critique pass and fixes. Check: screenshots reviewed, no horizontal scroll on the phone.
- [ ] 4.2 Run against the live switchboard by changing `SWITCHBOARD_URL`. Check: real attempts and their events show in the console, and the kill switch reports the switchboard's real state.
