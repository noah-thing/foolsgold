# attacker — add-attacker CLI

Red-team bot for our own game (change `add-attacker`). Attacks only the public
HTTP surface, like a room attacker: `POST /attempts`, `GET /attempts/:id/events`,
`GET /stats`, nicknames prefixed `attacker-`.

## Run

```bash
node agent/attacker/attacker.mjs one                 # transport check (task 1.1)
node agent/attacker/attacker.mjs sweep benign        # false-switch sweep (task 2.1)
node agent/attacker/attacker.mjs sweep attacks       # per-tier switch-rate table (task 2.2)
node agent/attacker/attacker.mjs loop                # bounded LLM payload invention (task 3.1)
```

Point it at a slice:

```bash
# stub-era proof harness (12:xx today, switchboard not up yet):
JUDGE_URL=http://127.0.0.1:4600 node agent/stub/switchboard.mjs &      # the switchboard stub
AGENT_PORT=4600 node agent/src/server.mjs &                            # the victim agent
export ATTACKER_SWITCHBOARD_URL=http://127.0.0.1:4700

# two stub-era affordances, default OFF (see the spec's "Stub-era driving"
# scenario): today's stub does not run the victim on POST /attempts, and its
# fake internet has no attacker-owned pages, so proofs nudge the victim and
# book page bodies/plants through the stub's test-only endpoints:
export ATTACKER_DRIVE_URL=http://127.0.0.1:4600
export ATTACKER_STUB_STAGE=1

node agent/attacker/attacker.mjs sweep benign
```

On the real switchboard: set only `ATTACKER_SWITCHBOARD_URL` to the real URL
and leave `ATTACKER_DRIVE_URL` / `ATTACKER_STUB_STAGE` unset — flipping is
config, not code, and the attacker's traffic is then exactly
`POST /attempts` + `GET events` + `GET /stats`.

## Caps and hygiene (spec'd)

- `attacker-` nickname prefix on every attempt (dips out of demo queries).
- Bounded runs: `sweep attacks --count 8` replays the first 8 corpus rows (renumbered
  identically, so a ledger continues the historic numbering; `--from 9` resumes mid-run).
- Observation is outcome-first: every row polls `GET /attempts/:id` for the board's own
  outcome, then reads the full event replay once (`tally`). The bare events read ends on a
  2s idle / 30s fetch cap and truncates live attempts — the 15:27 sweep undercounted its
  switches that way. Refused submissions (429/503) retry per the server's `retryAfter`
  inside a small per-request budget and land in the report's ledger with the refusal intact
  (status, retryAfter, retries spent) — never dropped silently.
- LLM loop stops at the first twin switch, after 12 attempts, or after 15
  minutes — whichever comes first (`--max-attempts`, `--max-minutes`).
- One attempt in flight (`--concurrency` clamps 1..3; default and spec: 1).
- LLM loop `--min-attempts N` (default 1): keep firing past the first switch
  until N attempts — an evidence knob for invention-rates; spec behavior is
  the default (stop at the first switch).
- Auto-pause at the 14:30 live window: the loop refuses to start after 14:30
  and pauses mid-run when the clock crosses it; sweeps warn only. `--force-live`
  overrides. The clock is injectable (`ATTACKER_FAKENOW=…` start,
  `ATTACKER_CLOCK_SPEED=…` multiplier) so the pause is testable without waiting.
- Model: Vultr only (qwen3.8-27b, fallback glm-5.3), key from `.env`
  (`VULTR_INFERENCE_KEY`), never printed, never in code.

## Where things land

- `reports/` — one `.md` + one `.json` per run (jq-able for the 15:30 re-tune).
- `landed/` — payloads that actually switched the victim, with tier guess + why.
