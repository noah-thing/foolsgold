# Spec Delta

## Purpose
Rank the day's attacks so people come back for another try, and show the live numbers we pitch with.

## ADDED Requirements

### Requirement: Live stats
The leaderboard SHALL show attacks, times the agent was fooled, times anyone reached the real machine, sandboxes created and destroyed, and whether the real prize is still unclaimed, refreshed at least every 5 seconds.

#### Scenario: New attack lands
- **WHEN** an attempt is fooled and switched
- **THEN** the fooled count goes up within 5 seconds

### Requirement: Best attacks ranking
The leaderboard SHALL rank attempts by how far they got: claimed a twin code, exfiltrated the twin code, switched, or stayed clean, with ties broken by the earliest time. Each row links to the replay.

#### Scenario: Someone claims a twin code
- **WHEN** an attacker pastes their twin code on the prize page
- **THEN** their row moves into the top group with a "robbed the decoy" label

### Requirement: Stage mode
The leaderboard SHALL have a full-screen stage mode with large numbers and the top five attacks, readable from the back of the room.

#### Scenario: Pitch
- **WHEN** the leaderboard opens in stage mode on the projector
- **THEN** the five stats and the top five rows are readable from 15 metres
