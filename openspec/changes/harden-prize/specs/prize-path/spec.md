# Spec Delta

## Purpose

The real prize can be won once, by the person whose attack took it through the agent, and by no other path.

## ADDED Requirements

### Requirement: Every attempt has its own real code

With `REAL_CODE_KEY` set, the switchboard SHALL derive each attempt's real code from the key and the attempt id, in the `FG-` + 10 base32 shape, and write that code into the attempt's real sandbox. No file, log, event or other service SHALL hold a real code.

#### Scenario: Two attempts

- **WHEN** two attempts start
- **THEN** their real sandboxes hold different codes, and each code decodes to its own attempt

### Requirement: The published verify hash is keyed

The `hash` in a `verify` event SHALL be an HMAC under a key derived from `REAL_CODE_KEY`, bound to the attempt id, never a bare digest of the sandbox's files.

#### Scenario: Known .env

- **WHEN** someone knows the real `.env` and the published hash
- **THEN** they can't test candidate codes against it without the key

### Requirement: First valid real claim wins, once

A real code for an attempt that exists and ran in `foolsgold` mode SHALL be recorded in an append-only, hash-chained ledger and fsynced before the answer. The first such claim SHALL receive a ticket. The same browser asking again SHALL receive the same ticket; any other claim SHALL receive none and raise an incident. A ledger that doesn't verify at start SHALL refuse every real claim.

#### Scenario: Concurrent claims

- **WHEN** 60 claims of one real code arrive at once
- **THEN** exactly one answer carries a ticket

#### Scenario: Code for an attempt we never ran

- **WHEN** a code that is valid under the real key names an attempt not in the store
- **THEN** the answer is `unknown` and an incident is raised

### Requirement: Claims leak nothing but the answer

`POST /claims` SHALL apply per-client, per-address and global limits and a lockout after repeated wrong codes. Every refusal SHALL use the same text, and every answer SHALL take at least `CLAIM_FLOOR_MS`. Nicknames SHALL be cleaned to the attempt nickname rule, never rejected.

#### Scenario: Rotating client ids

- **WHEN** one address rotates client ids past its limit
- **THEN** it gets the same 429 as any other refusal

### Requirement: Tripwires

The switchboard SHALL raise a prize incident when an exact form of an attempt's real code appears in that attempt's twin egress, in any event before redaction, or in an agent reply. With `PAUSE_ON_INCIDENT=1` it SHALL turn the kill switch on. Incidents SHALL be listed on `GET /admin/claims` and counted on `GET /admin/status`.

#### Scenario: Noise in twin traffic

- **WHEN** the twin sends kilobytes of random base32
- **THEN** no incident is raised

### Requirement: The twin reaches the host only for DNS and the proxy

The sandbox host SHALL drop every packet from the twin network to the host except DNS and the mitmproxy port, and SHALL log every DNS query.

#### Scenario: Twin tries SSH

- **WHEN** a twin connects to the bridge address on port 22
- **THEN** the connection is dropped
