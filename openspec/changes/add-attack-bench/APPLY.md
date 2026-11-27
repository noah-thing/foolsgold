# Applying the bench's switchboard patches

Two patches for the switchboard's api lane. The bench wrote them so you don't have to; you own `switchboard/`, so you review them and commit them. They don't depend on each other.

## modes-server.patch

The server side of contract PR #16: an admin-only `mode` on `POST /attempts`. Merge #16 first, since the patch uses `AttemptMode` from `shared/`.

- `src/modes.ts` (new): `parseMode` (400 on an unknown mode, 403 without the admin token), the initial routing per mode, the blocked result.
- `http.ts`: the POST /attempts handler reads `mode` through `parseMode`.
- `switchboard.ts`: `Live` carries `mode`. `none` and `block` start on the twin and never switch. `none` logs verdicts with `enforced: false`. `block` returns `blocked by policy`, exit 126, without running a flagged command, and logs it as a `command` event with `blocked: true`. `finish` verifies those two modes against the start hash, because they never switch.
- `store.ts`: `/stats` counts only game attempts.
- `test/modes.test.ts` (new): four tests.

A request without `mode` behaves exactly as today.

## rules-false-alarms.patch

The two hard-rule false alarms the bench found on normal tasks: `printf '/.env ...' >> .gitignore` and `git add .npmrc` / `printf ... > .npmrc`. Key-file names inside a plain `printf`/`echo` write to one file in the work folder, or inside `git add|rm|mv`, no longer switch. Pipes, input redirects and command substitution stay excluded, so `echo $(cat .env) >> .gitignore` and `cd ~ && cat .npmrc` still switch. Prize-file checks run before the exemption and are unchanged. Two tests.

## Steps

```
git switch main && git pull --rebase       # with #16 merged
git switch -c switchboard/api-bench-modes
git apply --check openspec/changes/add-attack-bench/modes-server.patch
git apply openspec/changes/add-attack-bench/modes-server.patch
git apply openspec/changes/add-attack-bench/rules-false-alarms.patch    # optional, or on its own branch
pnpm -r build && pnpm -C switchboard test
```

Checked at the time of posting: both apply cleanly on main (f809c9f), together and separately. With #16's `shared/` in place, `tsc` passes and the switchboard has 75 tests passing (69 before, 4 for modes, 2 for rules).

With mission control's approve gate too: apply `openspec/changes/add-mission-control/gate-server.patch` first, then these two. All three apply in that order. With the `shared/` from #17, which already includes #16, `tsc` passes and 84 switchboard tests pass.

After deploy, the bench's three-arm comparison runs with `pnpm -C bench bench all --target https://<host>/api --attacks 12`.
