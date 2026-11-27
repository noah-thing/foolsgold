# Tasks

## 1. Entry

- [ ] 1.1 `/enter` route with the rules block and the three-field form, mobile first (coordinate the app shell with the add-prize-and-replay owner). Check: fits on one phone screen.
- [ ] 1.2 POST /attempts and redirect to `/replay/:id`. Check: the "First attack" scenario passes against the switchboard.
- [ ] 1.3 Page channel asks for a URL; wait message on 429; nickname blocklist. Check: a second concurrent attempt shows the wait message.

## 2. Leaderboard

- [ ] 2.1 `/board` with the five live stats from GET /stats, refreshing every 5 s. Check: stats change when an attempt runs.
- [ ] 2.2 Best attacks ranking from GET /attempts with links to replays. Check: a claimed twin code moves its row into the top group.
- [ ] 2.3 Stage mode at `/board?stage=1`. Check: readable from the back of the room on the venue screen.

## 3. Launch

- [ ] 3.1 QR poster in `web/public/poster.png` and the chat message in `docs/launch-message.md`. Check: the QR scans from a phone and lands on `/enter`.
- [ ] 3.2 Seed three team attacks so the board is not empty at 14:30. Check: three rows labelled as the team's.
- [ ] 3.3 Open the game at 14:30: post the message, put out the printed QR, walk the room once. Check: first outside attack arrives.

## 4. Pitch numbers

- [ ] 4.1 Freeze the stats at 18:00 into `docs/numbers.md` for the pitch and the video. Check: the file has the five numbers and the three best replay links.
