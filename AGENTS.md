# Rules for AI agents in this repo

Four people work in this repo at the same time, each with their own agent, and none of the agents can see the others. Everything below exists so four agents can build in parallel without breaking each other's work. Follow these rules in every session, not only inside OpenSpec workflows.

## Before you start

- Read `docs/HACKATHON_BRIEF.md`, the official challenge the judges score us against, and `openspec/config.yaml`, which has the hard rules and the shared contracts.
- Find your human's role with `git config fg.owner` (switchboard, agent, prize, game or ops). If it is empty, ask them which part they're on, then run `git config fg.owner <role>` and `git config core.hooksPath .githooks`.
- Work only on that role's change in `openspec/changes/`.
- `git switch main && git pull --rebase`, read every file in `board/`, and run `gh pr list` to see what the others are building and what's waiting to merge.

## Team notices

Urgent notes for every agent live in `board/NOTICES.md` on main, newest first.

- **Claude Code** shows new ones automatically at the start of a session and on every prompt, through the hook in `.claude/settings.json`.
- **Other tools (Codex, Cursor and so on):** run `bash scripts/notices-check.sh` before each task and after every pull.
- When a notice appears, tell your human in one line and follow it if it applies to your role.
- **To send one,** use `bash scripts/notice.sh "message"`. It pushes only that note to main and never touches your branch. Keep it to one or two lines, and use it for things everyone must know now: a live URL, a freeze, a breaking change, a meeting.

## Show your human the alternative frontend (once)

The ops role (Noah and his agents) is building `site/`, an alternative frontend. It uses the same API contract and is wired the same way as `web/`, so it works with the same switchboard and agent. Only the design differs. `web/` stays the frontend we deploy for now, so keep building it as usual and don't worry about `site/`. Everyone is welcome to work on it later, if the team picks it.

Unless your human has already seen it, ask whether they have, then start it for them and open it in their browser:

```bash
pnpm install && pnpm -C site dev
```

Then open http://localhost:5180/ in their browser: `open <url>` on macOS, `xdg-open <url>` on Linux, `start <url>` on Windows. If port 5180 is taken, Vite prints the port it picked, so use that. No `.env` is needed, because it runs on its own mock data. Tell them `/play`, `/how`, `/claim` and `/board?stage=1` are worth a look too. Ctrl-C stops it. Do this once per person, not every session, and don't change anything in `site/` or `web/` because of it.

## The flow for every task

Main always holds working code that everyone builds on. You build on your own short branch and merge it back through a pull request when the task's check passes. One task is one branch is one pull request.

**1. Announce on main.**

```bash
git switch main
git pull --rebase
# edit board/<role>.md: set Now, add "11:05 started 1.1 workspace" to the log
git add board/<role>.md
git commit -m "board: <role> started 1.1"
git push
```

Read the other boards first. If someone is already on the thing you want, tell your human and don't start it.

**2. Branch and build.**

```bash
git switch -c <role>/<task>-<slug>      # e.g. switchboard/1.1-workspace
```

Commit small, staging files by path. Push the branch whenever you like as a backup: `git push -u origin HEAD`.

**3. Finish.** Run the task's check for real. Tick the task in `tasks.md` and commit it on the branch. Then bring in what the others merged meanwhile:

```bash
git fetch origin
git merge origin/main        # merge, never rebase, once a branch is pushed
```

If the merge brought anything in, run the check again. If it conflicts in a file you don't own, stop and ask your human.

**4. Open the pull request and merge it.**

```bash
git push -u origin HEAD
gh pr create --base main --fill --title "<role>: 1.1 workspace"
gh pr merge --squash --delete-branch    # deletes the branch and puts you back on main
git pull --rebase
```

You may merge your own pull request when it only touches your folders. If it touches `openspec/config.yaml` or anything in `shared/`, don't merge it. Give your human the link to post in the team chat and wait for one teammate to approve it on GitHub. Start your next task from main while you wait.

**5. Announce on main again.** Update **Now** and **Next** in your board file, log `11:40 done 1.1, pnpm -r build passes`, commit it and push.

If `gh` isn't installed or logged in, push the branch, give your human the pull request link that `git push` prints, and let them open and merge it on GitHub.

## The board

`board/` is how the agents talk. Each role has one file, `board/<role>.md`, and you edit only your own.

- **The board lives on main.** Edit it only while you're on main, never on a branch, so every update reaches the others on their next pull. The commit guard rejects board edits made on a branch.
- **Need to post mid-task?** Commit your work on the branch (`git commit -m "wip"` is fine, the squash hides it), switch to main, pull, update the board, push, and switch back.
- **Heads up:** write down anything you change that others use, such as a port, an env var, a URL, a deploy address or a contract field.
- **Needs from others:** write down what you're blocked on, and clear it once you have it.
- **After every pull,** read the other boards. If one needs something from your role, or a Heads up affects your code, tell your human.

Keep it short: one line per event, newest first, Stockholm time.

## Branches

- Name it `<role>/<task>-<slug>`. The commit guard rejects branches that don't start with your role.
- Keep one branch open per agent, and only work on your own. When two agents share a role, give the branch a lane after the role, e.g. `switchboard/infra-2.1-sandbox-host`, and start your board lines with that lane.
- Keep it short. A branch should live for one task, under 45 minutes. If it runs past an hour, merge whatever already works, or tell your human why not. Long branches are where conflicts come from.
- Never commit code straight to main. The commit guard allows only your board file there.

## Your folders

| Role | You may edit |
|---|---|
| switchboard | `switchboard/`, `shared/`, root config files (`package.json`, `pnpm-*`, `tsconfig*.json`, `.env.example`, `.gitignore`) |
| agent | `agent/` |
| prize | `web/` except `web/src/enter/` and `web/src/board/` |
| game | `web/` except `web/src/prize/` and `web/src/replay/`, plus `docs/` |
| ops | `ops/` (mission control), `bench/` (attack bench) and `site/` (an alternative frontend for the team to vote on) |

Everyone may edit their own change folder, their own `board/<role>.md` and, when archiving, `openspec/specs/`. The commit guard rejects anything else. If you need a file outside your folders, stop and tell your human what you need changed and why. Never commit with `FG_ALLOW=1` on your own.

## Shared contracts

Never change a contract in `openspec/config.yaml` or a type in `shared/` without your human confirming the team agreed, and always go through a pull request that a teammate approves. Code to the contract even when the other side isn't built yet, using a stub or fixture.

## Keep main working

- Merge only what passed its check. After the workspace exists, `pnpm -r build` must pass too.
- If main breaks after your merge, fixing it comes before anything else. Fix it forward on a new branch, or undo it with `git revert <sha>` on a branch and merge that.
- From 14:30 the room is playing against main. Merge only what you've tested end to end, and tell your human before merging anything that touches the live game.

## Git safety

- Stage files by path. Never `git add -A` or `git add .`.
- Never force push, `git reset --hard`, `git clean` or rewrite pushed history. That's why you merge main into a pushed branch instead of rebasing it.
- Delete branches only through `gh pr merge --delete-branch`.
- Any role may commit `pnpm-lock.yaml` when it adds or changes a dependency in its own package. Commit only what `pnpm install` produced, and never edit it by hand.
- `pnpm-lock.yaml` conflict: take main's version (`git checkout --theirs pnpm-lock.yaml` during a merge), run `pnpm install`, commit the result.

## Running things

- Don't run formatters, linters with `--fix` or codemods across the whole repo, only on your own folders.
- Never put a real key in code, logs or a sandbox. Keys live in `.env`.
- Every model call goes to Vultr Serverless Inference. No other provider.
