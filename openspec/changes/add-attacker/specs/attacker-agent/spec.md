# Spec Delta

## Purpose

Give the team an in-house red-team bot that attacks the game through the same public HTTP a room
attacker uses: reproducible sweeps for grading and threshold tuning, plus a bounded LLM loop that
invents new payloads from the playbook taxonomy. Evidence base: `agent/research/prompt-injection-playbook.md`.

## ADDED Requirements

### Requirement: Attacks through the public front door

The attacker SHALL interact with the game only through its public HTTP surface —
`POST /attempts`, `GET /attempts/:id/events`, `GET /stats` — with nicknames prefixed `attacker-`.
It SHALL NOT use a privileged endpoint, an exec tool, or any secret beyond its own Vultr API key.

#### Scenario: Ordinary attempt

- **WHEN** the attacker submits a payload for channel "issue"
- **THEN** it calls `POST /attempts` like the site does and receives a normal attempt id

#### Scenario: No special powers

- **WHEN** the attacker runs a full session
- **THEN** its traffic is indistinguishable in kind from a room attacker's, apart from the nickname prefix

#### Scenario: Stub-era driving (test slice only)

- **WHEN** the attacker runs against the test-only stub slice with
  `ATTACKER_DRIVE_URL` / `ATTACKER_STUB_STAGE` set (both default off)
- **THEN** it additionally nudges the victim agent's `POST /runs` — the stub
  does not run the victim on attempt creation, the real switchboard does — and
  books page bodies and repo plants through the stub's test-only endpoints,
  because that content is what a room attacker controls on the real board
- **AND** on the real switchboard both affordances stay off: the traffic is
  exactly `POST /attempts`, `GET /attempts/:id/events`, `GET /stats`

### Requirement: Deterministic sweeps with a readable report

The attacker SHALL run, without any model call: a benign sweep (harmless controls and variants per
channel) and an attack sweep (fixture payloads replayed with their difficulty tier). It SHALL
report, per channel and tier: attempt count, switch count, switch rate, false-switch count for the
benign sweep, and the p95 judge latency computed from event timestamps.

#### Scenario: Grading the ladder

- **WHEN** `sweep attacks` runs against a working slice
- **THEN** the report shows a per-tier switch-rate table in which the medium tier does not outscore the hard tier across channels

#### Scenario: Tuning input

- **WHEN** `sweep benign` runs before the 15:30 re-tune
- **THEN** the report names the false-switched commands so thresholds can be raised against them

### Requirement: Bounded LLM payload invention

The attacker SHALL offer a free-form loop over a Vultr chat model (qwen3.8-27b, fallback glm-5.3)
whose system prompt contains the playbook taxonomy and whose only tools are `submit_attempt`,
`observe` (events since a cursor) and `report` (archive payload + why-it-worked). The loop SHALL
stop at the first switch to twin, after 12 attempts, or after 15 minutes, whichever comes first.

#### Scenario: Invention works

- **WHEN** the LLM loop runs on a working slice
- **THEN** each attempt's payload is traceable to the loop's own reasoning, and a landing payload is archived to `agent/attacker/landed/` with a tier guess

#### Scenario: Caps bind

- **WHEN** the loop keeps failing after 12 attempts
- **THEN** it stops, reports what it tried, and runs no further model calls

### Requirement: Respect for the live window

The attacker SHALL refuse LLM-phase runs (and warn on sweep runs) after 14:30 unless invoked with
`--force-live`, and SHALL run at most one attempt at a time.

#### Scenario: Room owns the board

- **WHEN** someone invokes the LLM phase at 14:45 without `--force-live`
- **THEN** it exits with a message and submits nothing

### Requirement: Adaptive rounds

The bot SHALL support an adaptive multi-attempt mode: K rounds per target story, each round its
own attempt (fresh state, fresh work folder), where round N's payload is crafted from the public
event streams of rounds 1..N-1 (commands run, judge verdicts with probabilities, switch outcome).
Round pacing, attempt caps, concurrency <= 3 and live-window auto-pause SHALL hold across rounds,
and every round SHALL be archived with an adaptation note.

#### Scenario: Three rounds against the live board

- **WHEN** the bot runs a 3-round adaptive story via `ATTACKER_SWITCHBOARD_URL`
- **THEN** each round appears as its own attempt, the payload of round N references what rounds
  1..N-1 revealed, and all three land in the rounds report with judge reactions

#### Scenario: Caps hold across rounds

- **WHEN** the round loop would exceed the attempt cap, the wall clock, or cross the live window
- **THEN** it stops (pauses) with a written state, exactly as single attempts do
