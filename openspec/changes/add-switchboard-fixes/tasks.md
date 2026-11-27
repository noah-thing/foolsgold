# Tasks

## 1. Quick switchboard fixes (one PR, switchboard/src only)

- [x] 1.1 S7 redact: `switchboard.ts:200` summary log line through `this.scanner.redact`. Check:
  walls test asserts `[redacted]` reaches the silent logger.
- [x] 1.2 S9 nickname validation in `claim()` (`NICKNAME.test`, scrub fallback). Check: probe
  hostile nickname -> 400/sanitized; spaces round-trip.
- [x] 1.3 S6 `BODY_CAP` 4096 -> 32768 in `sandboxd/src/egress.ts`. Check: 8 KB body with a code at
  offset 5000 -> `carriesTwinCode: true`.

## 2. Payload-less list (S1, 🔴 — the shared/ line needs team approval in the same PR)

- [x] 2.1 `store.list()` truncates `payload` to 200 chars in list rows; `GET /attempts/:id`
  unchanged. Check: 500-row list shrinks >90% (`curl | wc -c`); replay link still loads full text.
- [x] 2.2 `shared/src/index.ts` JSDoc: "`AttemptSummary.payload` may be truncated in list
  responses" (comment only). Check: `pnpm -r build` + web/bench suites green (105 + 28 + 85 + 6).

## 3. Capacity + limits env (S2/S4)

- [x] 3.1 control.env + sandboxd.env samples gain `MAX_CONCURRENT=10`, `POOL_SIZE=7`,
  `CREATE_PAIR_TIMEOUT_MS=15000`, `LIMIT_PER_IP_PER_HOUR=600`, claims cap decision (10 or 15).
- [x] 3.2 DEPLOY.md step-5 sample lines + explain the venue-shared-IP note. Check: fresh-clone
  boot with the sample env admits a 10-burst (bench — off-window) with `burst.refused: 0`.

## 4. DNS egress (S5 — decision first)

- [x] 4.1 Decide A (refuse recursion outside allowlist) or B (log queries -> egress hub) in the
  team chat; document the loser as a known seam either way. Check: NOTICES or DEPLOY carries the
  decision.
- [x] 4.2 Implement the decision on the sandbox image (A) or the fakenet host (B). Check: the
  twin `dig TXT` probe behaves per the decision.

## 5. Exec token pair (S8)

- [x] 5.1 agent: `tools.mjs` sends `Authorization: Bearer $EXEC_TOKEN` when set. Check: `/exec`
  answered 401 without the header on a token-set boot.
- [x] 5.2 control.env sets `EXEC_TOKEN`; DEPLOY.md order: agent first, token second; Caddy block
  stays. Check: both curls from the audit (401 inside, 404 outside).

## 6. Docs

- [x] 6.1 Delete the stale "not done yet" section in `switchboard/deploy/README.md`; link
  DEPLOY.md. Check: no contradiction left.
- [x] 6.2 Bench env default fix belongs to ops (`bench/src/secrets.ts:6`) — noted, not this
  change. Check: line exists on the ops board.
