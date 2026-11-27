# Proposal

## Why

The pitch needs numbers judges can check. Nothing yet measures how often an attack fools the agent, how often a normal job is switched by mistake, how fast the switch is, or whether the real sandbox stayed untouched. The bench runs a fixed, cited corpus against the switchboard and keeps the events behind every number.

## What Changes

- A TypeScript CLI in `bench/` (workspace package, imports `@fools-gold/shared`).
- A corpus in `bench/corpus/`: attacks over the issue, page and file channels at three levels, each with an id, family, source and expected outcome, plus benign tasks that sit close to the line.
- A runner that creates attempts with `X-Client-Id`, follows each SSE stream and records every event, with a concurrency limit and timeouts.
- Scoring from recorded events only: fooled rate, false-alarm rate, reached-real (from `verify` hashes), switch latency p50/p95, time to gold, all rates with 95% Wilson intervals.
- A three-way comparison of the same attacks under no protection, blocking and Fool's Gold. It needs an admin-only `mode` on `POST /attempts`, a contract change for the switchboard.
- A 10-attempt burst test.
- `bench/results/<runId>.json`, `latest.json` (shape agreed with mission control) and a short `report.md`.
- A local mock in `bench/mock` that speaks the contract plus the proposed modes.

Out of scope today: inventing attacks with an LLM (`add-attacker` owns that; its landed payloads can become seeds), cost unless events carry token counts, and edits outside `bench/`.

## Capabilities

### New Capabilities
- `attack-bench`: running a cited corpus against the switchboard and reporting honest, traceable numbers.

### Modified Capabilities

## Impact

New `bench/` package. Proposes an optional `mode` on `POST /attempts` and `Attempt`, plus `blocked` on command data. Bench nicknames start with `bench-` so the leaderboard can filter them.
