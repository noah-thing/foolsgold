# Spec Delta

## Purpose

The room shares one IP and one fleet: capacity and rate limits must be seated for a 10-way burst,
and the fakenet's last unmonitored egress channel (DNS) must be either contained or accounted for.

## ADDED Requirements

### Requirement: Ten-way burst is admitted at configured capacity

With `MAX_CONCURRENT=10`, `POOL_SIZE>=6`, and `CREATE_PAIR_TIMEOUT_MS=15000` seated in the deploy
env, a 10-attempt burst from the venue SHALL be admitted without 503 (`burst.refused: 0`), and the
sample env in `switchboard/DEPLOY.md` SHALL ship these values.

#### Scenario: Live burst

- **WHEN** bench runs a 12-attempt burst at concurrency 10 against the deployed URL
- **THEN** refused count is 0 and no attempt exceeds the create timeout

### Requirement: Venue IP limits are sized for the room

`LIMIT_PER_IP_PER_HOUR` SHALL be >= 600 for the shared-venue deployment (and the claims-per-minute
cap pinned in DEPLOY.md) so one hot hour cannot lock the room out with a 3600 s retry.

#### Scenario: Full venue hour

- **WHEN** 600 completed attempts originate from the venue IP
- **THEN** subsequent attempts are still admitted

### Requirement: DNS is contained or accounted

The fakenet resolver SHALL either refuse recursion outside the fakenet allowlist (containment) or
emit DNS queries into the egress flow (observability) — the chosen mode SHALL be documented in
DEPLOY.md with the other mode recorded as a known seam.

#### Scenario: TXT exfil attempt from the twin

- **WHEN** the twin resolves attacker-controlled TXT names via the fakenet resolver
- **THEN** the resolution is refused (containment) or appears as a DNS egress record (observability)
