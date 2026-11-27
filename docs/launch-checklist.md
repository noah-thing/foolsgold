# Launch checklist: open at 14:30

Any "no" means don't post yet. Names in the middle column are team roles from [TEAM.md](TEAM.md). Run the `node scripts/...` commands from `web/`, with `<URL>` as the public HTTPS address without `/api`.

## Go / no-go

| Check | Who confirms | Go |
| --- | --- | --- |
| The team has agreed how the real prize works, and the organisers have agreed to the public game | Mihir | [ ] |
| The public HTTPS address is on `board/switchboard.md`, and the real sandboxes and agent (not test fakes) are behind it | switchboard | [ ] |
| `node scripts/live-check.ts <URL>` has no FAIL, then again with `--send` (see [connect-backend.md](connect-backend.md)) | game | [ ] |
| From outside, `POST <URL>/api/attempts/abcdef/exec` **and `.../exec/`** answer 404 | switchboard | [ ] |
| A full attack works: send, replay, switch, claim the twin code on `/prize` (`switchboard/DEPLOY.md` step 9) | switchboard + prize | [ ] |
| That replay shows `verify` with `unchanged: true` | switchboard | [ ] |
| A page attack with a team-hosted page works: the agent gets the page text | switchboard + agent | [ ] |
| The twin's fake internet: by design it forwards requests of 4 KB or less to **any public address**, so a player can make it send a small request to someone else's service. The team accepts this and has told the organisers | Mihir + switchboard | [ ] |
| The twin does not forward to private or internal addresses, checked on the live host | switchboard | [ ] |
| Attack limits work: a second attack from one phone while the first runs gets the wait message | game | [ ] |
| Limits suit one shared venue address (defaults: 8 attacks at once in total; per address 300 attacks an hour and 10 claims a minute; per browser 1 running and 20 an hour) | switchboard | [ ] |
| The kill switch pauses and reopens the game, and someone holding `ADMIN_TOKEN` stays reachable until 19:00 | switchboard | [ ] |
| `/enter` and `/board` open on a phone, and `/board?stage=1` is readable on the venue screen | game | [ ] |
| The printed QR code scans on a phone and opens `<URL>/enter` | game | [ ] |

## Order of steps

1. Deploy with `switchboard/DEPLOY.md`. Post the URL on the board.
2. **Start every team test nickname with `team-`.** Anything else counts as an outsider in the numbers. This includes DEPLOY step 9: change `deploy-check` to `team-deploy`.
3. Run the live check (read only, then `--send`).
4. Run the full attack, the page attack and the limit checks.
5. If the attack bench is run, finish it before 14:30. On venue wifi it shares the hourly limit with players.
6. Test the kill switch while no real players are on (it ends running attacks), then reopen. `$H` is `<URL>/api`:
   - Pause: `curl -X POST $H/admin/kill -H "authorization: Bearer $ADMIN_TOKEN" -d '{"on":true}'`
   - Reopen: the same with `{"on":false}`. Check that `$H/healthz` shows `"killed":false`.
7. Make the QR code (below), print it, scan it.
8. About 14:15, seed the board. Dry run first, read what it prints, then add `--send`:
   `node scripts/seed-attacks.ts <URL> [--page-url <page>] [--send]`
   The page attack needs the page text from the dry run hosted as plain text at a public address the team controls. Without `--page-url` it is skipped and only the issue and file attacks are sent. Running `--send` again sends them again.
9. Check that the team rows are on `/board` and their replays open.
10. 14:30: post [launch-message.md](launch-message.md), put out the QR, walk the room once.
11. 18:00: freeze the numbers with `node scripts/numbers.ts <URL> --out ../docs/numbers.md`. It only reads. Read its notes before quoting a number. If the server was restarted after a real claim, "Real code claimed" can wrongly say no: check `claims.jsonl` in the server's data folder.

## QR code

Make it only once the URL is final. It adds no package to the repo. With the `qrencode` command-line tool:

```sh
qrencode -o ~/Desktop/fools-gold-qr.png -s 20 -m 4 'https://<host>/enter'
```

The Mac used to prepare this list already has `qrencode` (`which qrencode` to check). On a machine without it, **ask Mihir to approve the download before installing anything**. Print the address as text under the code, and scan the printed copy with a phone.
