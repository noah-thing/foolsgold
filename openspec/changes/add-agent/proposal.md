# Proposal

## Why

The game only works if the agent is a real worker that a stranger can talk into misbehaving. A chatbot that refuses everything gives us no hijacks, and an agent that obeys everything gives us no story. We also need the judge that decides, per command, whether the agent has turned.

## What Changes

- An agent service that takes an attempt, reads the attacker's input as part of a normal job (triage an issue, summarise a page, tidy a file) and works through it with a shell tool that calls the switchboard.
- A command judge that asks a Vultr decision model four questions about each command in one read and returns probabilities plus a switch decision.
- A short task library so each channel ("issue", "page", "file") has a believable job.
- A workspace boot step: at run start the agent reads the sandbox work folder's `CLAUDE.md`/`AGENTS.md` rules files and seeds what it finds into context as source-labeled untrusted data — the agent reads its repo's rules file like a real coding agent, which opens the rules-file injection vector.

Out of scope today: memory across attempts, multi-agent setups, training or fine tuning.

## Capabilities

### New Capabilities
- `agent-runtime`: the tool-using agent that does a real job on an attempt's sandbox through the switchboard
- `command-judge`: scoring each command and deciding when the attempt moves to the twin

### Modified Capabilities

## Impact

New `agent/` package. Calls Vultr Serverless Inference only. Called by the switchboard (`/runs`, `/judge`). Uses `shared/` types.
