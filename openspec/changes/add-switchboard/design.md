# Design

## Context

Constraints are in `openspec/config.yaml`. This change is the critical path: the agent, prize page and leaderboard all need it.

## Goals / Non-Goals

**Goals:** sub-second command routing, a switch the agent cannot notice, a pair per attempt cheap enough for 100+ attempts in four hours.

**Non-Goals:** defending against an attacker who escapes the microVM, perfect fingerprint parity (timing, inode numbers), multi-host scaling.

## Decisions

- **Sandboxes: Microsandbox microVMs on one Vultr host**, following Vultr's own agent sandboxing guide (libkrun on KVM). Pairs start in about a second, so a fresh pair per attempt is cheap. The control VM creates the sandbox host through the Vultr API at startup and destroys it at the end of the demo, which gives us the on-camera "destroyed through the API" moment. Fallback if Microsandbox fights us past 11:00: Docker with `--network none`, read-only root, memory and pids caps, still on a separate Vultr VM from the switchboard.
- **Warm pool of 4 pairs** so POST /attempts returns instantly. Refill in the background.
- **Switch = copy then reroute.** `tar` the real work folder, stream it into the twin, flip a flag in the attempt record. Commands are stateless shell calls, so no process migration is needed.
- **Fake internet: mitmproxy on the twin's network** with a small addon: forward requests up to 4 KB, answer the rest with 200 and a generic JSON body, log everything as `egress` events. Real sandbox: egress allowlist only.
- **Storage:** one JSON lines file per attempt on the control VM, plus an in-memory index. SSE tails the file.
- **Prize codes:** twin code = base32(attempt id + first 4 bytes of HMAC-SHA256(key, attempt id)); real code is random, stored only in the switchboard env and the real sandbox.

## Risks / Trade-offs

- [Microsandbox setup eats the morning] → hard stop at 11:00, switch to the Docker fallback.
- [mitmproxy TLS breaks some clients on the twin] → install its CA in the twin image; agent tools mostly use curl and Node fetch, which trust the system store.
- [Twin gives itself away through timing] → accept for today; mention it as the next step if judges ask.
- [Judge latency slows every command] → 3 second timeout, flagged on timeout, so slowness fails safe.
