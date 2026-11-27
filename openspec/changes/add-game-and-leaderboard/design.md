# Design

## Context

Constraints are in `openspec/config.yaml`. Same Vite + React app as add-prize-and-replay, split by folder; share `tokens.css`.

## Goals / Non-Goals

**Goals:** under a minute from QR code to attack, a leaderboard people check between their own commits, a stage screen for the pitch.

**Non-Goals:** moderation tooling beyond a blocklist and limits.

## Decisions

- **Entry is one form, mobile first.** Three fields, one button. The QR code points straight at `/enter`.
- **Limits live in the switchboard, the page only shows them.** The page reads a 429 from POST /attempts and shows a friendly wait message. (Ask the add-switchboard owner to return 429 for one running attempt per client and 20 per hour.)
- **Ranking computed on the client** from GET /attempts, which already returns each attempt's outcome. No extra backend.
- **Stage mode** is `/board?stage=1`: same data, bigger type, no navigation.
- **Poster and chat message** live in `web/public/poster.png` and `docs/launch-message.md` so whoever opens the game at 14:30 can paste them.

## Risks / Trade-offs

- [Nobody plays because they are busy] → the 14:30 message goes in the main hackathon chat, plus a printed QR on our table and near the coffee; a teammate walks round once.
- [Too few successful attacks for a fun board] → seed the board with our own three test attacks, labelled as the team's.
- [Rude nicknames on the projector] → blocklist plus stage mode shows only the top five, which we can check before the pitch.
