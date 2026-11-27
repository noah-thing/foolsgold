# Fool's Gold

An AI agent with a prize code hidden inside it, open to attack all day. Fool it and you get a code. Every code you can steal comes from a twin machine full of fakes, and the real one never moves.

Built at the Vultr Agent Runtime Hackathon, Stockholm, 27 November 2026.

## Team setup (5 minutes)

1. Install OpenSpec (needs Node 22.20+):
   ```bash
   npm install -g @fission-ai/openspec@latest
   ```
2. Clone and open the repo in your coding tool (Claude Code, Cursor or Codex). The OpenSpec skills are already in the repo under `.claude/skills` and `.agents/skills`, so restart the tool once if it was open.
3. Turn on the repo guard and set your role (once per clone):
   ```bash
   git config core.hooksPath .githooks
   git config fg.owner agent   # or switchboard, prize, game
   ```
   The guard stops commits that touch someone else's folders. Agents read the shared rules in `AGENTS.md` (Claude Code reads it through `CLAUDE.md`).
4. Pick your change:

   | Change | Folder you own | What you build |
   |---|---|---|
   | `add-switchboard` (role `switchboard`) | `switchboard/`, `shared/`, root config | Sandbox pairs, the switch, the fake internet. Critical path, and sets up the workspace first. |
   | `add-agent` (role `agent`) | `agent/` | The agent loop on Vultr models, and the command judge |
   | `add-prize-and-replay` (role `prize`) | `web/` shell, `web/src/prize`, `web/src/replay` | The prize page reveal and the attack replay. Sets up the web shell first. |
   | `add-game-and-leaderboard` (role `game`) | `web/src/enter`, `web/src/board`, `docs/` | Entry page, rules, leaderboard, launch at 14:30 |

5. Read your change, then build it:
   ```
   /openspec-apply-change add-agent
   ```
   (Codex: `$openspec-apply-change add-agent`.) The agent works through `tasks.md` and ticks tasks off. Run `openspec list` any time to see everyone's progress.
6. When your change is done: `/openspec-archive-change <name>`. That moves its specs into `openspec/specs/`.

New idea mid-day? `/openspec-explore` to think it through, `/openspec-propose <name>` to plan it as a new change.

## Rules we can't break

The full list, plus the shared API contracts every change relies on, lives in `openspec/config.yaml`. The short version:

- Backend on a Vultr VM. Every model call goes through Vultr Serverless Inference, nothing else.
- Agent commands run in a sandbox, never in our own processes. No real keys inside any sandbox.
- Public web app, public repo, demo video with the containment moment.
- Submit by 19:00. The game opens to the room at 14:30.

Need to change a shared contract? Say it in the team chat before you push.

## Working together

- Stay in your own folders. `shared/` changes need a heads-up.
- Pull before you push, commit small.
- Secrets go in `.env` (copy `.env.example`), never in git.
- OpenSpec sends anonymous usage stats. Turn that off with `export OPENSPEC_TELEMETRY=0`.

## The day

| Time | Milestone |
|---|---|
| 11:00 | One command runs in a sandbox through the switchboard; agent calls a Vultr model |
| 13:00 | First end-to-end attack: entry, agent, switch, twin code |
| 14:30 | Game opens to the room |
| 17:00 | Replay and leaderboard checked on the venue screen |
| 18:00 | Numbers frozen, video recorded |
| 19:00 | Submitted |
