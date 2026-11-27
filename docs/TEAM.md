# Team setup

How the four of us build Fool's Gold in one day without our agents tripping over each other.

## Get going (5 minutes)

1. Install OpenSpec (needs Node 22.20 or newer):
   ```bash
   npm install -g @fission-ai/openspec@latest
   ```
2. Clone the repo and open it in Claude Code, Cursor or Codex. The OpenSpec skills ship inside the repo, in `.claude/skills` and `.agents/skills`, so restart the tool once if it was already open.
3. Turn on the commit guard and set your role, once per clone:
   ```bash
   git config core.hooksPath .githooks
   git config fg.owner agent   # or switchboard, prize, game
   ```
   The guard rejects commits that touch someone else's folders. Agents read the shared rules in `AGENTS.md`, and Claude Code reads them through `CLAUDE.md`.
4. Pick your change:

   | Change | Role | Folders you own | What you build |
   |---|---|---|---|
   | `add-switchboard` | `switchboard` | `switchboard/`, `shared/`, root config | Sandbox pairs, the switch, the fake internet. Critical path. Sets up the workspace first. |
   | `add-agent` | `agent` | `agent/` | The agent loop on Vultr models, and the judge |
   | `add-prize-and-replay` | `prize` | `web/` shell, `web/src/prize`, `web/src/replay` | The prize page reveal and the attack replay. Sets up the web shell first. |
   | `add-game-and-leaderboard` | `game` | `web/src/enter`, `web/src/board`, `docs/` | Entry page, rules, leaderboard, the 14:30 launch |
   | `add-mission-control`, `add-attack-bench` | `ops` | `ops/`, `bench/` | The operator console with the approve gate and live Vultr fleet, and the attack bench that produces our honest numbers |

5. Build it:
   ```
   /openspec-apply-change add-agent
   ```
   In Codex, type `$openspec-apply-change add-agent`. Your agent works through `tasks.md` and ticks tasks off. Run `openspec list` to see everyone's progress.
6. When your change is done, run `/openspec-archive-change <name>` to move its specs into `openspec/specs/`.

Got a new idea halfway through? Think it through with `/openspec-explore`, then plan it as a new change with `/openspec-propose <name>`.

## Rules we can't break

`openspec/config.yaml` holds the full list and the shared API contracts. The short version:

- The backend runs on a Vultr VM, and every model call goes through Vultr Serverless Inference.
- Agent commands run in a sandbox, outside our own processes. No real keys inside any sandbox.
- We need a public web app, a public repo and a demo video with the containment moment.
- We submit by 19:00. The game opens to the room at 14:30.

Before you change a shared contract, say so in the team chat.

## Working together

- Stay in your own folders. Tell the team before you touch `shared/`.
- Every task gets its own short branch, `<role>/<task>-<slug>`, and goes back to main through a pull request. You merge your own pull request, unless it changes `openspec/config.yaml` or `shared/`. Those need one teammate's approval first, so post the link in the chat. `AGENTS.md` has the exact commands, and the commit guard keeps code off main.
- Your agent announces every task in `board/<role>.md` on main before it starts, so the other agents see it on their next pull. Open `board/` or run `gh pr list` to see who is on what.
- Install the GitHub CLI and run `gh auth login` once, so your agent can open and merge pull requests.
- Keep secrets in `.env` (copy `.env.example`) and out of git.
- OpenSpec sends anonymous usage stats. Run `export OPENSPEC_TELEMETRY=0` to turn them off.

## The day

The only fixed deadline is **submission before 19:00**. There is no set launch time. The game opens to the room whenever the team agrees it's ready. The order still holds:

1. One command runs in a real sandbox through the switchboard.
2. A full attack works end to end: entry, agent, switch, twin code, claim.
3. The game opens to the room.
4. Replay and leaderboard are checked on the venue screen.
5. Numbers are frozen and the video is recorded.
6. Submitted on the Vultr community page, before 19:00.
