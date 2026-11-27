# Proposal

## Why

Nobody in the room can see what the switchboard is doing. The operator needs one screen to watch every attempt, hold the agent's replies, stop the game and check the Vultr bill, and the judges need that same screen on the projector to see the switch happen. The brief asks for exactly this: a dashboard of the execution loop, an approve-before-submit gate, and Vultr as the system of control.

## What Changes

- A Vite and React console in `ops/`, served at `/ops` behind an operator password.
- A small Node server in `ops/server` that holds every secret. It merges the switchboard's per-attempt event streams into one stream for the browser, proxies the admin endpoints with the admin token, and reads the Vultr API (instances, spend) with a 15 s cache.
- Screens: live attempts drawn as two rails, gold for real and green for twin, with the judge's bars and the switch latency; honest stats with the hash proof behind "reached real: 0"; the approve queue; the kill switch; the fleet and spend; bench results; a stage mode for the projector.
- An approve gate policy. Clean and twin replies auto-approve after a short countdown unless the operator holds them. Flagged replies on the real machine wait for a person and are rejected if nobody answers.
- A contract proposal, in its own PR: an `approval` event, `/admin/approvals` endpoints, and optional extra `/stats` fields.
- A mock switchboard in `ops/mock` that simulates a crowd, for development only.

Out of scope today: multiple operator accounts, editing a reply before it is sent, history beyond the switchboard's own store, and alerts outside the console.

## Capabilities

### New Capabilities
- `mission-control`: the operator console, its login, the live view of attempts, stats, fleet and spend, and stage mode
- `approval-gate`: holding the agent's final reply until a person or the written policy approves it

### Modified Capabilities

## Impact

New `ops/` package in the pnpm workspace. One Caddy route, `/ops/*` to the ops server on port 8790, owned by switchboard. New env vars on the control VM: `OPS_PASSWORD`, `OPS_SESSION_SECRET`, `SWITCHBOARD_URL`, `ADMIN_TOKEN`, `VULTR_API_KEY`. The gate needs the switchboard to implement the proposed endpoints.
