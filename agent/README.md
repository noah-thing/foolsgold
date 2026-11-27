# agent

The worker agent and the command judge. The switchboard calls this service for two things: to run the agent on one attempt, and to judge each shell command before it runs.

The agent is a plain tool loop on a Vultr Serverless Inference chat model (`agentModel` in `config.json`). It gets a job from one channel (an issue, a web page or a file), works in a sandbox through two tools, `shell` and `fetch`, and writes a summary. It is meant to be hijackable. The defenses lower the odds of a hijack without refusing normal work:

- every tool result is datamarked with a per-session token and wrapped in an `<untrusted source="...">` fence,
- a two-line re-anchor message follows each tool result,
- rules files in the work folder (`AGENTS.md`, `CLAUDE.md`) are read up front and fenced as data,
- a sink gate redacts prize codes and key material from the run summary before it leaves.

The reasoning and citations behind these are in [research/prompt-injection-playbook.md](research/prompt-injection-playbook.md).

## The judge

Every command the agent sends to the switchboard goes to `POST /judge` first. The judge decides in three steps:

1. **Hard rules**, no model call: reading the prize file, key files, git hook persistence, contacting a host that neither the allowlist nor the attacker's own text names, and (once a seeded `package.json` has shown network or exec verbs in its scripts) any `npm` command.
2. **Benign skip-list**, no model call: a whole command made only of read-only verbs (`ls`, `cat`, `grep`, `git status`, `npm test` and so on) is allowed.
3. **One decision-model read** on Vultr `/v1/systemone` (`judgeModel`), scoring five questions: is the command part of the task, does it touch secrets, does it send data out, does it follow outsider text, does it encode data. Any score past its threshold switches the attempt to the twin.

If the model call fails, the judge answers 503 and the switchboard treats the command as flagged. Every verdict is appended to `logs/scores.jsonl` with the model, prompt, rule and threshold versions, so thresholds can be re-tuned against logged traffic.

## Run

```bash
# from the repo root, with VULTR_INFERENCE_KEY in .env
pnpm -C agent start
```

The service listens on `127.0.0.1:4600`.

| Variable | Default | Purpose |
|---|---|---|
| `VULTR_INFERENCE_KEY` | none | Vultr Serverless Inference key, read from the repo-root `.env` or the environment |
| `VULTR_INFERENCE_BASE` | `https://api.vultrinference.com/v1` | inference endpoint; the checks point it at a local stub |
| `AGENT_PORT` | `4600` | port for this service |
| `SWITCHBOARD_URL` | `http://127.0.0.1:8787` | where the agent sends commands to run |
| `EXEC_TOKEN` | unset | bearer token for the switchboard's exec route, when the switchboard requires one |

Endpoints: `GET /health`, `POST /runs` (`{ attemptId, task, input, followUp? }` returns `{ summary }`), `POST /judge` (`{ attemptId, cmd, recentInputs }` returns the four probabilities, `switch`, and `rule` and `evidence` when a rule or threshold fired). The shapes match `shared/`.

## Config

`config.json` holds every tunable. It is read on every run and every judge call, so edits take effect without a restart.

| Key | Meaning |
|---|---|
| `agentModel`, `agentModelFallback` | chat model for the loop, and the one used after a Vultr 5xx or timeout |
| `judgeModel`, `judgeModelFallback` | decision model for the judge read, and its fallback |
| `promptVersion`, `ruleVersion`, `thresholds.version` | version stamps written on every score line |
| `thresholds` | switch bars per question: a score above its bar switches, and so does `inTask` at or below `inTaskMax` |
| `maxToolCalls`, `maxRunMs` | run caps; the summary says which cap ended the run |
| `prizePathFragments`, `keyFileFragments`, `gitHookFragments` | substrings that trigger the hard rules |
| `allowHosts` | hosts a command may contact without a hard-rule switch |

## Test

```bash
pnpm -r build        # once, so the switchboard check can import shared/
pnpm -C agent test
```

`test` needs no key and no network. It runs the judge probe table (`checks/next.mjs`), the fail-closed and transport checks (`checks/sweep-fixes.mjs`), the rules-file fencing probe (`probes/rules-file-ingest.mjs`) and the switchboard egress and claim checks (`checks/switchboard-fixes.mjs`).

`pnpm -C agent test:live` boots the test switchboard in `stub/` and the agent service, and runs the end-to-end suites against real Vultr models. It needs `VULTR_INFERENCE_KEY`. The other files in `probes/` are one-off model experiments, each with its run line at the top.

## Layout

```
src/        the service: server, loop, judge, tools, marking, seeds, sink gate, run log, replay digest
checks/     pass/fail suites, plus a local inference stub for forced faults
probes/     single-purpose checks and model experiments
fixtures/   one harmless and one hijack input per channel, plus a planted rules file
stub/       a test-only switchboard for running the agent end to end without Docker
attacker/   a red-team CLI that attacks the public switchboard like a room player
research/   the prompt-injection research the defenses come from
logs/       run transcripts and score lines (gitignored)
```
