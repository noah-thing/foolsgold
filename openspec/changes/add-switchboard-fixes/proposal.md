# Proposal

## Why

The switchboard/infra findings from the repo audit (`agent/research/repo-audit.md`, checkpoint-1
@ `0da89d2`) have no owner today: Ukachi is absent and the infra handoff is parked while the
game is already live at `http://<control-vm-ip>` (17 attacks, 10 fooled, 0 reached real by ~15:00).
The agent lane drafts this change on the human's instruction so the findings are implementable
without waiting for a lane owner; the switchboard PR that carries the code is team-merged and
Ukachi-reviewable.

Cross-lane note: S1 (payload-less list) edits `shared/src` docs (one `AttemptSummary` JSDoc line
plus the truncation behavior, no type change); fakenet DNS (S5) is shared-adjacent — both flagged
for the team chat inside.

## What Changes

- `GET /attempts` list rows stop carrying full payloads (S1, 🔴 venue-wifi/self-starvation of the
  board); replay keeps the full payload via `GET /attempts/:id`.
- `POST /claims` validates nicknames with the same `NICKNAME` rule `/attempts` uses (S9 ⚡).
- The agent-run summary log line goes through `SecretScanner.redact` like every other path (S7 🟡).
- `carriesTwinCode` scans egress bodies up to 32 KB instead of 4096 (S6 🟡 — exfil-stat evasion).
- Deploy env seated and documented: `MAX_CONCURRENT=10`, `POOL_SIZE=6-8`,
  `CREATE_PAIR_TIMEOUT_MS=15000`, `LIMIT_PER_IP_PER_HOUR=600+`, claims cap decision (S2/S4 🟠/🟡).
- DNS egress containment decision implemented or documented (S5 🟡 — logs queries into the egress
  hub as `method:'DNS'` records, or refuses recursion outside the fakenet allowlist).
- `EXEC_TOKEN` pair completed: agent sends `Authorization: Bearer $EXEC_TOKEN` on `/exec`
  (agent lane, in this change for traceability), control.env sets the token; Caddy block stays (S8 🟠 known).
- Stale "not done yet" section in `switchboard/deploy/README.md` deleted (S11 ⚡).

## Impact

Code + docs: `switchboard/src/{switchboard.ts,store.ts,http.ts,approvals.ts}` (small diffs),
`sandboxd/src/egress.ts` (one constant), `sandboxd/deploy/*` env samples, `switchboard/DEPLOY.md`,
`switchboard/deploy/README.md`, `shared/src/index.ts` (JSDoc only), `agent/src/tools.mjs`
(bearer header). No contract type changes. Spec deltas: `attempt-api`, `infra-capacity` (below).

Ops evidence baseline: `stats {attacks:17, fooled:10, reachedReal:0}` at 15:00; judge p95 952 ms
vs 3 s budget; bench burst 8-of-10 admitted at defaults.
