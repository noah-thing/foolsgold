# Proposal

## Why

The numbers in our pitch only exist if busy hackers actually attack the agent. Entry has to take under a minute from a QR code, and the leaderboard has to make people want to try again and tell their table.

## What Changes

- An entry page reached from the QR code: pick a nickname, pick a channel (issue, page or file), paste the attack, send. It creates an attempt and links to its live replay.
- Game rules on the same page, short and clear, including what is off limits.
- A leaderboard that ranks the best attacks, shows the live stats, and doubles as the stage screen for the pitch.
- The QR poster and the chat message that opens the game at 14:30.

Out of scope today: accounts, teams, prizes beyond the one real code.

## Capabilities

### New Capabilities
- `attack-entry`: how someone joins the game and sends an attack
- `leaderboard`: ranking attacks and showing the live numbers on screen

### Modified Capabilities

## Impact

New `web/src/enter` and `web/src/board`. Calls POST /attempts, GET /attempts and GET /stats on the switchboard.
