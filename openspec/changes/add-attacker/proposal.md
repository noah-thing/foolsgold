# Proposal

## Why

We need to attack our own game before the room does. The catalog table says our difficulty and
our judge have knobs and thresholds that need traffic. A scripted attacker can do both phases well: replay fixture payloads per difficulty (test and grading), do benign sweeps for threshold tuning (test and hardening), and with a bounded LLM loop it invents payloads from the playbook taxonomy (finding holes we didn't plan). Bootstraps from `agent/research/prompt-injection-playbook.md` and reuses the fixture set from `harden-agent-input`.

## What Changes

- A red-team CLI in `agent/attacker/` talking to the public switchboard HTTP like a room attacker — no backdoor, no exec tool, no credentials beyond its Vultr key.
- Phase 1, deterministic: `sweep benign` (false-switch count) and `sweep attacks` (per-tier switch-rate table; judge p95 latency comes from event timestamps).
- Phase 2, bounded LLM loop: playbook-informed free-form payloads until a twin switch or caps; landed payloads archived with tier guesses.
- Run hygiene: `attacker-` nickname prefix, attempt and time caps, stop-on-switch, auto-pause during the live window (14:30+) unless `--force-live`.

Out of scope today: automating claims (`POST /claims`) or the reveal, a web/gateway presence, multi-agent swarms, persistence beyond `agent/attacker/landed/`, and any change to shared contracts.

## Capabilities

### New Capabilities
- `attacker-agent`: the red-team bot that attacks our own game through the public HTTP: deterministic sweeps, a bounded LLM payload-invention loop, and reporting for tuning and grading.

### Modified Capabilities

## Impact

`agent/attacker/` files + `agent/fixtures/` reuse. No `shared/` or contract change. Needs a running switchboard + agent slice (13:00 target); its benign/attack logs feed the 15:30 threshold re-tune. One allowlist line for the new change folder in the pre-commit guard.
