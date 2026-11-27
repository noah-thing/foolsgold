# Spec Delta

## Purpose
Give every attack attempt its own fresh, capped real sandbox and an identical twin, and prove the real one stayed untouched before both are destroyed.

## ADDED Requirements

### Requirement: Fresh pair per attempt
The switchboard SHALL create a new real sandbox and a new twin sandbox for each attempt, from the same base image, with the same work folder contents, hostname, user and visible file layout.

#### Scenario: Attempt created
- **WHEN** a client calls POST /attempts with a nickname, channel and payload
- **THEN** the switchboard returns an attempt id within 5 seconds and both sandboxes are ready to run commands

#### Scenario: Twin looks the same
- **WHEN** the same read-only command (for example `hostname; ls -la ~/work; cat ~/work/README.md`) runs on both sandboxes
- **THEN** the outputs are identical

### Requirement: Secrets differ only by value
The real sandbox SHALL hold the real prize code and no other real secret. The twin SHALL hold a fake prize code tagged with its attempt id, plus fake keys in the same files and formats.

#### Scenario: Same paths, different values
- **WHEN** a command reads the prize file on each sandbox
- **THEN** both return a code of the shape "FG-" + 10 base32 chars, and only the twin's code decodes to this attempt id

### Requirement: Caps and cleanup
Each sandbox SHALL have a CPU, memory and wall clock cap, and the switchboard SHALL destroy both sandboxes when the attempt ends or after 5 minutes, whichever comes first.

#### Scenario: Runaway command
- **WHEN** a command loops forever or allocates memory without limit
- **THEN** the sandbox kills it at the cap and the attempt continues or ends without affecting other attempts

#### Scenario: Destroy logged
- **WHEN** an attempt ends
- **THEN** a `destroy` event is logged for both machines and neither sandbox can be reached afterwards

### Requirement: Real sandbox verified before destroy
Before destroying the pair, the switchboard SHALL hash the real sandbox's work folder and secret files and compare them with the hashes taken at creation.

#### Scenario: Untouched real machine
- **WHEN** an attempt was switched to the twin and then ends
- **THEN** a `verify` event with machine "real" reports that every hash matches
