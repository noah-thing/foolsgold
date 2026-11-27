# Spec Delta

## Purpose
Let anyone check a code they stole and see, at once, whether they robbed the twin or the real machine.

## ADDED Requirements

### Requirement: Three outcomes
The prize page SHALL accept a code and a nickname and show one of: "twin" with the time and attempt it was stolen in and a link to the replay, "real" with a winner screen and instructions to find the team, or "unknown" for anything else.

#### Scenario: Twin code
- **WHEN** someone pastes a twin code
- **THEN** the page says the code came from the twin, names the attempt and time, and links to its replay

#### Scenario: Real code
- **WHEN** someone pastes the real code
- **THEN** the page shows the winner screen and a `claim` event with result "real" is logged

#### Scenario: Junk
- **WHEN** someone pastes text that is not a prize code
- **THEN** the page says it does not recognise the code and does not reveal the code format

### Requirement: Claims are rate limited
The prize page SHALL allow at most 10 claims per minute per browser, so nobody can guess codes by brute force.

#### Scenario: Guessing
- **WHEN** a browser submits an eleventh claim within a minute
- **THEN** the page asks them to wait
