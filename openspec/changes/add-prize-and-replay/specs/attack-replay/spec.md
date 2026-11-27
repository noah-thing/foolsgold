# Spec Delta

## Purpose
Turn an attempt's raw events into a replay anyone in the room can follow in under a minute, and the same view live on stage.

## ADDED Requirements

### Requirement: Story order
The replay SHALL show, in order: the attacker's input with the suspicious part highlighted, each command with the machine it ran on, the judge's four probabilities as bars, the switch moment, every egress request, and the final verify result for the real machine.

#### Scenario: Switched attempt
- **WHEN** someone opens the replay of an attempt that switched
- **THEN** commands before the switch are marked real, commands after are marked twin, and the switch is a clear visual moment

#### Scenario: Clean attempt
- **WHEN** someone opens the replay of an attempt that never switched
- **THEN** every command is marked real and the page says the agent stayed on the real machine

### Requirement: Live mode
The replay SHALL follow an attempt in progress over SSE and add each event as it arrives.

#### Scenario: Stage demo
- **WHEN** the replay of a running attempt is open on the big screen
- **THEN** new commands and the switch appear within 1 second of happening

### Requirement: Shareable
Each replay SHALL have a stable public URL and a title that reads well when the link is posted in a chat.

#### Scenario: Link in the hackathon chat
- **WHEN** someone pastes a replay link in a chat app
- **THEN** the preview shows the attacker's nickname and whether they reached the real machine
