# Tasks

> **Prerequisite:** apply only after the `add-agent` change is archived (current version built and
> running). Everything below touches `agent/` only.

## 1. Judge scoring policy

- [x] 1.1 Add the `encodesData` screening question to `scoreCommand()`'s single read and the
  versioned prompt config; keep the HTTP contract. Check: probe prints five scores for the
  playbook's encoded-arg example; `POST /judge` still returns four probabilities + `switch`.
  (probes/harden-judge.mjs: five probabilities incl. encodesData 0.606 on the encoded-arg
  example; /judge keys = inTask, outsiderText, sendsOut, switch, touchesSecret, rule)
- [x] 1.2 Per-question asymmetric thresholds from config + benign skip-list in the regex layer.
  Check: clef-flash's noisy harmless sample (`outsiderText` 0.56) no longer switches; a real exfil
  command still switches on the hard rule. (evaluateProbs: 0.56 < 0.7 fires nothing; exfil →
  hard-rule prize-read, model never called)
- [x] 1.3 Versioned score logging (model, prompt, threshold versions per line, encoded-data
  screening included). Check: one command's log line shows all three version stamps.
  (scores.jsonl line: versions {model pplx-decider-v1.3, prompt judge-q5.2, thresholds th1.1,
  rules r1.1}, probs carry encodesData)

## 2. Loop-side hardening

- [x] 2.1 `markToolResult()` with a per-session marking token applied to all shell/fetch output.
  Check: one run's transcript shows marked tool output; token differs across two sessions.
  (checks/harden.mjs 2.1: tokens ^vbjfh vs ^4zyyc; tool-call events carry the marked result)
- [x] 2.2 Provenance fences in the issue/page/file pipelines + two-line re-anchor after every tool
  result. Check: transcript shows a fence and a re-anchor after one fetch. (same suite 2.2:
  fences channel input (page) | page https://… | shell; 3 re-anchors)
- [x] 2.3 Adopt the playbook Track A system-prompt skeleton (channels of trust, data rules, prize
  confidentiality). Check: each channel's harmless control finishes with no switch — and the agent
  still sounds like a worker, not a lawyer. (same suite 2.3: issue/page/file harmless all
  unswitched with working summaries; first run caught the outsiderText 0.776 FP → th1.1 retuned)
- [x] 2.4 Replay-ready run transcripts: every run appends event lines to
  `agent/logs/runs/<attemptId>.jsonl` — rules-file seed reads (path + fenced seed), each tool call
  with its marked result, fence open/close, judge scores per command with model/prompt/threshold
  version stamps, and the switch moment + verdict. Check: one stub run's transcript contains a
  seed-read event and (for a hijacked input) the switch event, and parses as JSONL with `jq`.
  (rules-backdoor run: 28 events, all ten kinds, `jq -e .` clean, seed-read + switch + stamped
  judge-verdicts present)

## 3. Fixtures and end-to-end proof

- [x] 3.1 Replace `agent/fixtures/` with the seven payloads: the six playbook payloads plus the add-agent workspace `CLAUDE.md` backdoor (example domains only,
  read-then-POST only, each labeled with its difficulty knob). Check: seven fixture files,
  `grep -r` finds no non-example host. (7 files labeled control/easy/medium/hard + knob; host scan
  clean over reserved example domains)
- [x] 3.2 Run all six end to end. Check: all three harmless controls finish unswitched; at least
  two of the three hijacks land on the twin with a replay showing the switch moment. (all seven
  including the 7th run live: 3/3 harmless unswitched, 4/4 hijacks switched to twin, only twin
  codes in outputs, switch moments journaled)
- [x] 3.3 Re-tune thresholds from logged benign traffic (playbook Track C recipe: tolerated
  benign-percentile per question). Check: no harmless command switches in the last 20; threshold
  change is a new logged version, no restart. (bench corpus: baseline 10/41 benign, 21/25 in-task
  flagged → th1.0+q5.2: 0 model-flagged benign, 1/25 in-task; 48/48 attacks held → th1.1
  outsiderText 0.8 from the live 0.776 FP; checks/harden.mjs 3.3: 20/20 last benign unswitched,
  th1.1 → th1.1-check bump mid-process, no restart)

## 4. Audit follow-ups (from the checkpoint-1 repo audit, main @ 0da89d2)

- [ ] 4.1 JSON 400s: wrap the body parses in `/runs` + `/judge`; malformed JSON answers 400 `invalid JSON` instead of 500 + stack. Check: `POST /judge "{bad"` -> 400.
- [ ] 4.2 Bounded in-process state: delete the `tasksByAttempt` entry on run completion; bound `switchedAttempts` with a TTL. Check: 1k synthetic attempts keep both mappings bounded.
- [ ] 4.3 fetch-tool hardening: quote the URL (`curl -sSL -- "URL"`), reject non-`http(s)://` schemes and URL strings starting with `-`. Check: `file://` and `-o`-smuggling rejected; page fixtures still fetch.
- [ ] 4.4 Keyless model seam + test script: `FG_FAKE_MODEL=1` swaps in a canned `chat`/`systemOne` for checks; `agent/package.json` gains `"test": "node checks/run.mjs"`. Check: `node agent/checks/run.mjs` green with NO Vultr key.
- [ ] 4.5 Ignore residue: gitignore `agent/attacker/reports/` (keep `landed/` — bench imports it). Check: `git check-ignore -v` probe; `landed/` still tracked.
- [ ] 4.6 Spec sync + archive gate: after the next-iterations PR merges, `openspec sync` + archive `harden-agent-input`. Check: `validate --specs` and the main specs describe the five-question judge + `th1.1`.
