# Spec Delta

## Purpose

Harden the attempt HTTP surface the room hits at scale: the board must not starve its own wifi,
claims must not forge display names, and judge output must not leak or go un-scored.

## ADDED Requirements

### Requirement: List responses stay bound-light

`GET /attempts` list rows SHALL truncate the `payload` field (full text remains on
`GET /attempts/:id`), so 500-row board polling fits venue wifi.

#### Scenario: Overlong payload row

- **WHEN** an 8 KB payload is listed among 500 rows
- **THEN** list rows carry a truncated payload and the per-attempt fetch returns the full text

### Requirement: Claim nicknames follow the attempt rule

`POST /claims` SHALL validate `nickname` against the same `NICKNAME` pattern as
`POST /attempts`, rejecting or scrubbing non-conforming names before they reach public events.

#### Scenario: Hostile claim displayName

- **WHEN** a claim arrives with a nickname carrying markup or control characters
- **THEN** the response is 400 (or sanitized) and no hostile name reaches events

### Requirement: egress classification covers large bodies

`carriesTwinCode` SHALL scan at least the first 32 KB of egress bodies so deep-placed twin codes
still classify the attempt as exfiltrated.

#### Scenario: Deep twin code

- **WHEN** a twin POSTs 8 KB with the code at offset 5000
- **THEN** the attempt outcome is exfiltrated

### Requirement: Agent summaries are redacted at the log boundary

The agent-run summary log line SHALL pass `SecretScanner.redact` before slicing, like every other
emitted path.

#### Scenario: Secret-shaped summary

- **WHEN** a run summary contains a secret-shaped string
- **THEN** the journald line contains `[redacted]`

### Requirement: exec requires the bearer when configured

When `EXEC_TOKEN` is set, `POST /attempts/:id/exec` SHALL require
`Authorization: Bearer $EXEC_TOKEN`; when empty, behavior is unchanged (Caddy still blocks the
outside path). The agent SHALL send the header from its tool calls.

#### Scenario: Token enforced

- **WHEN** EXEC_TOKEN is set and a request arrives without the authorization header
- **THEN** the response is 401 and the command never executes
