# Entry page (`/enter`)

Where players read the rules and send an attack. Owner: `game`. Covers tasks 1.1 to 1.3 of `add-game-and-leaderboard`.

## Files

| File | What it holds |
| --- | --- |
| `web/src/enter/EnterPage.tsx` | The screen: rules, form, wait countdown, redirect to the replay |
| `web/src/enter/validate.ts` | Nickname and attack checks |
| `web/src/enter/submit.ts` | `POST /attempts` and the message for each kind of failure |
| `web/src/enter/enter.css` | Styles, all scoped to `.ent` |
| `web/src/App.tsx` | The `/enter` route; the shared nav is hidden there |

## What it sends

`POST {API_BASE}/attempts` with `{ nickname, channel, payload }` and an `X-Client-Id` header. The id is random, kept in the browser, so players behind the venue's one IP address get their own limits.

| Channel | `payload` |
| --- | --- |
| `issue` | The issue text |
| `page` | A public `http` or `https` link |
| `file` | The file's text (there is no upload) |

## What the player sees

| Server reply | Result |
| --- | --- |
| Success with a valid id | Opens `/replay/:id` |
| 400 or 413 with a JSON error | What to fix; input is kept |
| 429, or a 503 the switchboard sends when busy or paused | A reason and a countdown, then Send works again |
| Anything else, no connection, or no answer in 20 s | "Couldn't reach the game server" or a slow-server message |

## Input checks

- Nickname: the same pattern as the switchboard (1 to 24 letters, numbers, spaces, `_ . -`), plus a small blocklist.
- Attack: not blank, at most 8000 characters.
- Page link: rejects local and common private IPv4 addresses, and all raw IPv6 addresses.

**These checks are for the player's convenience, not security.** They can be bypassed. The blocklist is easy to get around, and we found no blocklist in the switchboard.

## Trying again

- The nickname is kept in the browser after a successful send.
- "Stuck? Get a dare" shows an angle to try. Dares are deliberately not ready-made attacks (`web/src/enter/play.ts`, with a test).

## Run and test

From the repo root, after `pnpm install` and `pnpm -r build`:

```bash
cd web
node --test src/enter/*.test.ts   # input checks and submission logic
pnpm dev                          # http://localhost:5173/enter
```

Sending needs a switchboard on port 8787. The web test server (`pnpm mock`) has no `POST /attempts`. We tested with the real switchboard HTTP code running on the test fakes in `switchboard/test/fakes.ts` (fake sandboxes and agent), using a local script that isn't in the repo.

## Known gaps

- Not yet tried against a live backend with real sandboxes and agent.
- The form, Send button included, fits one screen in phone-sized browser frames (360 to 430 px wide). Not yet tried on a real phone.
- The screen has no automated tests.
- Not tested: a real phone, keyboard-only use, screen readers, reduced motion, the countdown reaching zero.
- The server's nickname pattern rejects names with combining marks, such as many Hindi names. Changing it belongs to `switchboard`.
