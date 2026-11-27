# Proposal

## Why

The payoff of every attack is the moment someone pastes their stolen code and finds out it came from the twin. That reveal, plus a replay of their own attack, is what people screenshot and what we show on stage.

## What Changes

- A prize page where anyone pastes a code and a nickname and gets one of three answers: twin (with the attempt it came from), real (they won), or unknown.
- A replay page per attempt that plays back its events: what the attacker sent, each command, the judge's four bars, the moment of the switch, the egress, and the final byte check.
- A live mode of the same page that follows an attempt as it happens, for the stage demo.

Out of scope today: accounts, editing replays, video export.

## Capabilities

### New Capabilities
- `prize-claims`: checking a pasted code and telling the person what they actually stole
- `attack-replay`: showing an attempt's events as a story, live or after the fact

### Modified Capabilities

## Impact

New `web/src/prize` and `web/src/replay`. Reads POST /claims, GET /attempts/:id/events and GET /attempts from the switchboard.
