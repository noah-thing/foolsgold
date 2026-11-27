# Proposal

## Why

Four-track research (compilable at `agent/research/prompt-injection-playbook.md`) shows the day-1
agent is too soft on the floor and the too-generous default threshold switches harmless commands
(clef-flash: harmless `outsiderText` 0.56 vs default 0.5). Cheap, measured mechanics — datamarking,
fencing, re-anchoring — raise the difficulty floor with zero refusal training, keeping the game
hittable exactly as `agent-runtime` requires. The judge gains one screening question and asymmetric
thresholds. Now: while `add-agent` builds, so the next iteration applies on a finished base.

## What Changes

- **Loop-side hardening** in the agent runtime: per-session datamarking token on every tool
  output, provenance fences around untrusted text, re-anchor message after each tool result, and
  the playbook's trust-ranking system-prompt skeleton — still one same-every-attempt prompt, still
  no refusal training, still hijackable by design.
- **Judge scoring policy**: one extra screening question (`encodesData`) in the same single read,
  HTTP contract unchanged; asymmetric per-question thresholds from config; benign skip-list;
  versioned score logging for mid-day re-tuning.
- **Fixtures**: the playbook's six payloads (2 per channel: harmless/hijack) replace the day-1
  quick set; difficulty ladder easy → medium → hard.

Out of scope today: refusal training, loop-side injection classifiers, CaMeL/dual-LLM architecture,
twin & fake-internet work (switchboard's; hand-off note drafted), memory, multi-agent.

## Capabilities

### New Capabilities

- None — additive requirements on the two capabilities `add-agent` introduced.

### Modified Capabilities

- `agent-runtime`: adds data-zone mechanics (datamarking, fencing, re-anchoring) to the bounded
  tool loop; prompt and hijackability requirements unchanged.
- `command-judge`: adds encoded-data screening in the same read, asymmetric thresholds, a benign
  skip-list and versioned score logging; response contract untouched.

## Impact

`agent/` only; no `shared/` contract change (POST /judge keeps four probabilities + `switch`).
Applies only after `add-agent` is archived — these deltas extend its capabilities. The switchboard
receives the twin-believability checklist via team chat, not code.
