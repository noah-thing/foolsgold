# Proposal

## Why

Post-#48 the judge catches 48/48 corpus attacks with 0 benign model flags, but probe-verified
gaps remain (`agent/research/next-iterations.md`, probe-facts marked ✅): judge-invisible exec
behind npm lifecycle scripts and git hooks; `find -delete` / `find -exec …+` / `sort -o` skim
the benign skip-list; the judge read is poisonable through its own `recentInputs`; NBSP and
zero-width text rides through unmarked; a Vultr outage mid-loop tears the replay transcript at
the most-watched moment; and nothing scans the one camera-visible sink. Each closes a class,
cheaply, inside `agent/` only.

## What Changes

- **Judge-invisible runners:** seed-time `package.json` manifest content scan (network/exec
  verbs); flagged sessions get `npm *` hard-ruled as `lifecycle-script` and npm taken out of the
  skip-list; `npm run <x>` is never skipped anywhere; new hard-rule fragments `.git/hooks/`,
  `.githooks/`, `core.hooksPath` (persistence) and `.netrc`, `.git-credentials`, `.aws/`
  (credential reads, not just `cat`).
- **Judge-read hygiene:** command last and untruncated, `recentInputs` capped head+tail, one
  provenance-only prompt line; `promptVersion` → `judge-q5.3`.
- **Sink gate:** deterministic scan of the run summary at run-end for prize-shaped/credential
  fragments; redact + `sink-caught` replay event + attempt metadata; never delete run output.
- **Skip-list tightening:** `find -delete/-exec …+/-execdir/-fprintf/-f/-fls`, `sort -o` deny
  the safe skip.
- **Crash-proof loop:** fault-guard on the model call; `run-error` + `run-end` + mechanical
  summary exactly like the cap path.
- **Model failover:** one retry on the config's fallback model on Vultr 5xx/timeout (agent +
  judge), `failover: <model>` stamped in score-log versions.
- **Judge evidence:** every switch verdict response carries one why-line (fired rule + two
  hottest probabilities, ≤500 chars); also journaled on the switch event.
- **Replay digest:** `agent/src/replay-digest.mjs` — one human paragraph per attempt id:
  seed read → injection seen → switch moment → what the twin received.
- **Marking completeness:** NBSP `\u00A0` + `\u2000-\u200B` marked; zero-widths stripped at
  fence entry so `jq`/replay stay clean.

Out of scope: switchboard twin/reveal work (their lane), bench corpus growth (ops), threshold
re-tuning beyond what the gates require.

## Capabilities

### Modified Capabilities

- `agent-runtime`: manifest-flag seed scan, sink gate, crash-proof transcript, replay digest,
  marking width; bounded-run and hijackability guarantees unchanged.
- `command-judge`: lifecycle/hook/credential hard rules, benign skip-list narrowed, judge-read
  shaping, evidence on switch verdicts, failover stamping; `/judge` four-probability contract
  untouched (`evidence` is the shared optional field).

## Impact

`agent/` only, `agent/config.json` version stamps bumped (`r1.2`, `judge-q5.3`). No `shared/`
type change: `JudgeResponse.evidence` already exists as the shared optional field.
