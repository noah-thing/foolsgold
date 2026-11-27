# Harden the prize path

## Why

The team is weighing a 1,000 kr cash prize for the real code. Today one static `REAL_PRIZE_CODE` sits in env files on several machines, the public `verify` event publishes a bare sha256 over the prize file and `.env` (a 50 bit offline search for anyone who has seen the real `.env`), the winner's page shows the real code in large type, and a real claim is one line in a log with nothing tying it to a person. If the code leaks once, anyone can claim it, more than once, and we can't tell who earned it.

## What changes

- Every attempt gets its own real code, derived from `REAL_CODE_KEY` in the same layout as twin codes. A real code names its attempt and dies with it. `REAL_PRIZE_CODE` keeps working as a legacy fallback.
- The published verify hash is keyed.
- Real claims go into a hash-chained, fsynced ledger. The first eligible claim wins and gets a ticket, shown only to the browser that ran the attempt. Later claims get nothing and raise incidents.
- Claims get per-client, per-address and global limits, a lockout for repeated wrong codes, one refusal text and a fixed response time.
- Tripwires: a real code in twin egress, in an event or in a reply raises an incident, and can pause the game.
- The twin can reach the sandbox host only for DNS and the proxy. DNS lookups are logged, and egress is scanned up to 32 KB.
- The bench checks leaks through the switchboard's incident count and no longer needs the plaintext code.
- `DEPLOY.md` gets the env, the rotation steps and the prize desk procedure.

## Contract

`POST /claims` may answer `ticket` (additive, in `shared/`). Real codes keep the `FG-` + 10 base32 shape. This needs a teammate's approval.

## Out of scope today

gVisor escapes, a compromised control VM, an external anchor for the ledger, and DNS records in the egress stream.
