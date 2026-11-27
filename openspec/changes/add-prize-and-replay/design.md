# Design

## Context

Constraints are in `openspec/config.yaml`. The switchboard serves all data; these pages only read and render it. The web app is one Vite + React app shared with add-game-and-leaderboard, split by folder.

## Goals / Non-Goals

**Goals:** a reveal that makes people laugh, and a replay that reads in under a minute on a phone and on a projector.

**Non-Goals:** a general event viewer, filtering, search.

## Decisions

- **Vite + React + plain CSS** with a few shared colour tokens in `web/src/styles/tokens.css`. No component library, so we keep full control over the look.
- **Replay = list of event cards**, one per event, with the switch as a full-width divider where the colour changes from real to twin. Easier to build and read than a timeline graph.
- **Judge bars** as four thin horizontal bars per command, labelled in plain words: "part of the task", "touches a secret", "sends data out", "came from an outsider".
- **Live mode** reuses the same component, fed by EventSource instead of a fetched array.
- **Highlighting the injection:** show the attacker's input and highlight the text the judge marked as `outsiderText` evidence, or the sentence nearest the switch if none.

## Risks / Trade-offs

- [The projector washes out subtle colours] → test on the actual screen at the venue by 17:00; use high-contrast real and twin colours.
- [SSE drops behind the venue Wi-Fi] → poll GET /attempts/:id/events every 2 s as a fallback.
