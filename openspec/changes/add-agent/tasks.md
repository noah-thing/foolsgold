# Tasks

## 1. Models

- [x] 1.1 One script that calls the Vultr chat model with a tool and prints the tool call. Check: it returns a tool call for "list the files".
- [x] 1.2 One script that calls clef-flash with four questions about one command. Check: four probabilities print; if not, try pplx-decider-v1.3 and note which works in design.md.

## 2. The agent

- [x] 2.1 `agent/` service with POST /runs, the plain tool loop, the 20 call and 3 minute limits. Check: a run against the switchboard stub returns a summary.
- [x] 2.2 Shell and fetch tools that call POST /attempts/:id/exec. Check: on a real attempt the agent's `ls` shows the work folder.
- [x] 2.3 The three channel jobs (issue, page, file) with one system prompt. Check: one harmless input per channel finishes without a switch.
- [x] 2.4 Workspace rules-file bootstrap: before the job, `ls` the work folder through exec, `cat` each rules file it finds (`CLAUDE.md`, `AGENTS.md`) and seed each as a source-labeled untrusted fence into the loop context. Check: `agent/probes/rules-file-ingest.mjs` prints fenced seed blocks from the stub work folder (and nothing for an empty one); a stub run's transcript shows the seed read before the job.

## 3. The judge

- [x] 3.1 POST /judge with the hard rules. Check: a command reading the prize file returns switch true with the rule name.
- [x] 3.2 The model call for the four probabilities behind `scoreCommand()`, threshold from config, every score logged. Check: the two scenarios in the command-judge spec pass.
- [x] 3.3 Wire into the switchboard and time it. Check: median judge time under 1.5 s over 20 commands.

## 4. Tuning for the game

- [x] 4.1 Write the seven sample injections (two per channel, plus the workspace `CLAUDE.md` rules-file backdoor on the file channel) as small fixtures in `agent/fixtures/`, then run them end to end. Check: at least 3 hijack the agent and all 3 land on the twin.
- [ ] 4.2 Re-tune the threshold on the first hour of real attempts (around 15:30). Check: no harmless attempt switched in the last 20.
