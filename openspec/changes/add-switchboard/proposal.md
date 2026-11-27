# Proposal

## Why

The whole trick depends on one piece: every agent command passes through something outside the sandboxes that can send it to the real machine or, once the agent turns, to a twin full of fakes. Without the switchboard there is no game, no containment moment and no numbers.

## What Changes

- A switchboard service on the Vultr control VM that creates a real and twin sandbox pair per attempt and destroys it afterwards.
- One exec endpoint the agent uses for every command. The switchboard asks the judge, then runs the command on whichever machine the attempt is routed to.
- A one way switch: after the first flagged command the attempt stays on the twin, with the work folder copied over first.
- A fake internet for the twin that logs every request and lets small requests reach the attacker, so they really receive the fake code.
- A byte check of the real sandbox before destroy, logged as a `verify` event.
- The event log, SSE stream, recent attempts list and `/stats` from the shared contracts.

Out of scope today: multiple control VMs, persistent storage beyond JSON lines on disk, auth for the admin side.

## Capabilities

### New Capabilities
- `sandbox-pairs`: creating, capping, verifying and destroying the real and twin sandboxes for one attempt
- `command-routing`: running agent commands on the right sandbox, the one way switch, and the twin's fake internet

### Modified Capabilities

## Impact

New `switchboard/` package and `shared/` contract types. Runs on the Vultr control VM. Needs the real prize code and HMAC key in its env only. Every other change talks to it over HTTP.
