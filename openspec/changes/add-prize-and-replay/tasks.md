# Tasks

## 1. Base

- [ ] 1.1 Vite + React app in `web/` with routes `/prize`, `/replay/:id` and shared `tokens.css` (coordinate the app shell with the add-game-and-leaderboard owner). Check: both routes render on the public URL.
- [ ] 1.2 A fake events file for one switched attempt in `web/src/replay/fixtures/`, matching the Event contract. Check: it imports and type-checks against `shared/`.

## 2. Prize page

- [ ] 2.1 Code + nickname form calling POST /claims, with the three outcome screens. Check: the three prize-claims scenarios pass against the switchboard.
- [ ] 2.2 The twin reveal screen with the attempt time and a replay link; make it funny. Check: a teammate laughs.
- [x] 2.3 Rate limit message on too many claims. Check: the eleventh claim in a minute shows the wait message.

## 3. Replay

- [x] 3.1 Event cards in story order from the fixture, with the real and twin marking and the switch divider. Check: the "Switched attempt" scenario looks right on a phone.
- [x] 3.2 Judge bars with plain labels. Check: bars match the fixture probabilities.
- [x] 3.3 Injection highlight in the attacker's input. Check: the poisoned sentence in the fixture is highlighted.
- [ ] 3.4 Real data from GET /attempts/:id/events, then live mode over SSE with the polling fallback. Check: a live attempt fills in on screen as it runs.
- [ ] 3.5 Link preview title and meta tags. Check: pasting a replay link in Slack or Discord shows the nickname and outcome.

## 4. Stage

- [ ] 4.1 Projector pass: big text, high contrast, the switch readable from the back of the room. Check: view it on the venue screen by 17:00.
