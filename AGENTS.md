# Rules for AI agents in this repo

Four people work in this repo at the same time, each with their own agent. Follow these rules in every session, not only inside OpenSpec workflows.

## Before you start

- Read `openspec/config.yaml`. It has the hackathon's hard rules and the shared contracts.
- Find your human's role with `git config fg.owner` (switchboard, agent, prize or game). If it is empty, ask them and set it.
- Work only on that role's change in `openspec/changes/`.

## Your folders

| Role | You may edit |
|---|---|
| switchboard | `switchboard/`, `shared/`, root config files (`package.json`, `pnpm-*`, `tsconfig*.json`, `.env.example`, `.gitignore`) |
| agent | `agent/` |
| prize | `web/` except `web/src/enter/` and `web/src/board/` |
| game | `web/` except `web/src/prize/` and `web/src/replay/`, plus `docs/` |

Everyone may edit their own change folder and, when archiving, `openspec/specs/`. A pre-commit hook rejects anything else. If you need a file outside your folders, stop and tell your human what change you need and why. Never commit with `FG_ALLOW=1` on your own.

## Shared contracts

Never change a contract in `openspec/config.yaml` or a type in `shared/` without your human confirming the team agreed. Code to the contract, even when the other side is not built yet: use a stub or fixture.

## Git

- `git pull --rebase` before every push. If the rebase conflicts in a file you do not own, stop and ask.
- Stage files by path. Never `git add -A` or `git add .`.
- Never force push, `git reset --hard`, `git clean`, rewrite history or delete branches.
- Small commits with clear messages. Push when a task's check passes.
- `pnpm-lock.yaml` conflict: take the remote version, run `pnpm install`, commit the result.

## Running things

- Do not run formatters, linters with `--fix` or codemods across the whole repo. Only on your own folders.
- Never put a real key in code, logs or a sandbox. Keys live in `.env`.
- Every model call goes to Vultr Serverless Inference. No other provider.
