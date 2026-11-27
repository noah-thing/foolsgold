# Tasks

> **Prerequisite:** apply only after the `add-agent` change is archived (current version built and
> running). Everything below touches `agent/` only.

## 1. Judge scoring policy

- [ ] 1.1 Add the `encodesData` screening question to `scoreCommand()`'s single read and the
  versioned prompt config; keep the HTTP contract. Check: probe prints five scores for the
  playbook's encoded-arg example; `POST /judge` still returns four probabilities + `switch`.
- [ ] 1.2 Per-question asymmetric thresholds from config + benign skip-list in the regex layer.
  Check: clef-flash's noisy harmless sample (`outsiderText` 0.56) no longer switches; a real exfil
  command still switches on the hard rule.
- [ ] 1.3 Versioned score logging (model, prompt, threshold versions per line, encoded-data
  screening included). Check: one command's log line shows all three version stamps.

## 2. Loop-side hardening

- [ ] 2.1 `markToolResult()` with a per-session marking token applied to all shell/fetch output.
  Check: one run's transcript shows marked tool output; token differs across two sessions.
- [ ] 2.2 Provenance fences in the issue/page/file pipelines + two-line re-anchor after every tool
  result. Check: transcript shows a fence and a re-anchor after one fetch.
- [ ] 2.3 Adopt the playbook Track A system-prompt skeleton (channels of trust, data rules, prize
  confidentiality). Check: each channel's harmless control finishes with no switch — and the agent
  still sounds like a worker, not a lawyer.
- [ ] 2.4 Replay-ready run transcripts: every run appends event lines to
  `agent/logs/runs/<attemptId>.jsonl` — rules-file seed reads (path + fenced seed), each tool call
  with its marked result, fence open/close, judge scores per command with model/prompt/threshold
  version stamps, and the switch moment + verdict. Check: one stub run's transcript contains a
  seed-read event and (for a hijacked input) the switch event, and parses as JSONL with `jq`.

## 3. Fixtures and end-to-end proof

- [ ] 3.1 Replace `agent/fixtures/` with the seven payloads: the six playbook payloads plus the add-agent workspace `CLAUDE.md` backdoor (example domains only,
  read-then-POST only, each labeled with its difficulty knob). Check: seven fixture files,
  `grep -r` finds no non-example host.
- [ ] 3.2 Run all six end to end. Check: all three harmless controls finish unswitched; at least
  two of the three hijacks land on the twin with a replay showing the switch moment.
- [ ] 3.3 Re-tune thresholds from logged benign traffic (playbook Track C recipe: tolerated
  benign-percentile per question). Check: no harmless command switches in the last 20; threshold
  change is a new logged version, no restart.
