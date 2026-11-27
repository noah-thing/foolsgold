# Leaderboard (`/board`)

Owner: `game`. Covers tasks 2.1 to 2.3 of `add-game-and-leaderboard`.

## Files

| File | What it holds |
| --- | --- |
| `web/src/board/data.ts` | Fetches stats and attempts, ranks them. Drops attack text before it reaches the screen |
| `web/src/board/BoardPage.tsx` | The screen, refresh loop and stage mode |
| `web/src/board/board.css` | Styles, all scoped to `.brd` |

## Behaviour

- Reads `GET /stats` and `GET /attempts?limit=500` every 4 seconds, without overlapping requests.
- Ranking: robbed the decoy, got the twin code out, sent to the twin, stayed on the first machine. Ties go to the earliest attack. Running attacks are listed separately.
- Shows the top 20, or the top 5 in stage mode (`/board?stage=1`).
- If the server stops answering, the last numbers stay on screen, marked as old with their time.
- The app contains no sample data.
- Attempts with nicknames starting `bench-` (the `ops` attack bench) are left out of the ranking and the running list. **The server's totals still count them.**

## What the numbers mean

| Label | Server field |
| --- | --- |
| Attacks | `attacks` |
| Agent fooled | `fooled`: attempts that switched |
| Reached the real machine | `reachedReal`: attempts whose final check found the real machine changed |
| Sandboxes created | `sandboxes`. The spec also asks for "destroyed", but the server has no such count, so we don't show one |
| Real prize | `realClaimed` |

Numbers use the body font because the pixel font's 2, 3 and 8 look alike.

## Test

```bash
cd web
node --test src/board/*.test.ts
```

## Known limits

- The web test server (`pnpm mock`) doesn't send `outcome` on attempts, so the board shows no rows against it. Use the real switchboard code.
- Only the newest 500 attempts are ranked.
- The server sends every attack's full text with the list. With many long attacks, each refresh could reach several MB (an estimate, not measured) and exceed the 3.5 s timeout on slow Wi-Fi. A list without `payload` from `switchboard` would fix it.
- Not tested: the venue screen, a real phone, keyboard-only use, screen readers, reduced motion.
