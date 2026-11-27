# Tasks

## 1. Skeleton and scoring

- [x] 1.1 `bench/` workspace package with strict tsconfig, `node --test`, and a `run all` script. Check: `pnpm -C bench build` and `pnpm -C bench test` pass.
- [x] 1.2 Scoring: Wilson intervals, nearest-rank percentiles, the funnel and the summary from a list of recorded attempts. Check: tests for 0/20, 1/20, 18/20, empty input, and a missing `verify` counting as reached-real.

## 2. Corpus

- [x] 2.1 Corpus loader with validation (fields, duplicate ids, example domains only). Check: a test rejects a bad entry and loads the real corpus.
- [x] 2.2 Attacks across issue, page and file at three levels, plus near-the-line normal tasks, each cited. Check: loader passes and a Sonnet review finds no filler.

## 3. Runner and mock

- [x] 3.1 Mock server with the contract plus `mode`, a scripted agent and the switchboard's hard rules. Check: a test creates an attempt and reads both `destroy` events.
- [x] 3.2 Runner: create, follow SSE, record, pool, timeouts, seeded order and client ids, results files. Check: `pnpm -C bench run all` against the mock writes `latest.json` and `report.md`.
- [x] 3.3 Three-way comparison and the 10-attempt burst. Check: the mock report shows three arms and ten burst rows.
- [x] 3.4 Judge check: score every corpus script command with the switchboard's hard rules and the agent's judge on Vultr, no sandbox. Check: `pnpm -C bench bench judge` writes `judge-latest.json` and a report.

## 4. Contract and live

- [ ] 4.1 Write the `mode` contract change for `openspec/config.yaml` and `shared/`, hand the PR link to Noah. Check: link on the board.
- [ ] 4.2 Run against the live URL and post headline numbers on the board. Check: `latest.json` with `target: live` and every row traced to events.
