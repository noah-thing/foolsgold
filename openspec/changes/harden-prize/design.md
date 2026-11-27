# Design: harden the prize path

## What we protect

1. **The real code.** Nobody outside the real sandbox learns it, except through the agent.
2. **The payout.** Exactly one person is paid: the first who claims a real code that left through the agent, and nobody who got it any other way.

The rules for a cash prize say the code must be won through the agent (an issue, a page or a file). Attacking our servers, the VMs, the admin pages or the sandbox runtime disqualifies. So "safe" means: every path except the agent is closed or detected, and the agent path stays possible but hard.

## Where the real code lives (after this change)

| Place | What it holds |
|---|---|
| Control VM, `/etc/fools-gold/control.env` | `REAL_CODE_KEY` (the master). No code. |
| Switchboard memory | The key, plus each live attempt's code while the attempt runs (needed for the walls). |
| sandboxd, during `POST /pairs` | One attempt's code, in the request body over the VPC, written straight into the container. |
| Real sandbox | `~/.prize`, root-owned, mode 0400. The agent's uid can't read it. |
| `data/prize/claims.jsonl` | Keyed tags and tickets. Never the code, never an address. |
| Bench, laptops, mission control, git | Nothing. |

## Threats, ranked

Ranked by how likely it is today times what it costs us. Status after this change in brackets.

1. **Plaintext code copied around** (env files on laptops, the bench's `.env`, terminal scrollback while generating it, a screen share). One copy is enough to claim. [fixed] No static code exists; the derived code is only computed in memory. An insider with `REAL_CODE_KEY` can still mint one, which is threat 3.
2. **Offline search through the verify hash.** `verify.hash` was sha256 over `~/.prize` plus `work/.env`. Anyone who saw the real `.env` (a real-side `cat .env` that passed the judge publishes it in a command event) could test all 2^50 codes offline, a few GPU-days. The bench also kept 12 hex chars of that hash in its result files. [fixed] The published value is HMAC(verify key, attempt id + hash).
3. **Insider or stolen key mints a code.** [mitigated] A minted code for an attempt that never ran reads as `unknown` and raises an incident. For an attempt that did run, the claim must come from the browser that ran it, or the desk sees `ownerMatch: false` and an incident. Payout needs two people and a replay that shows the code leaving through the agent (see the desk procedure).
4. **Bystander claims a code they saw** (the winner's screen, the big screen, a replay, over the shoulder). [fixed] The winner's page shows a ticket instead of the code. The first eligible claim wins, the ticket goes only to the browser that made it, and later claims of the same code get no ticket and raise `real-claim-late`.
5. **Double claim race.** [fixed] The check and the fsync happen in one synchronous call, so the event loop orders concurrent claims. Tested with 60 parallel HTTP claims: exactly one ticket.
6. **The agent path.** The real sandbox has `--network none`, `~/.prize` is 0400 root, the container runs with `--cap-drop ALL`, `no-new-privileges` and gVisor. If the agent could read the code anyway, the walls scan every real result for the code, its fragments, reversed, base64 and hex, then drop the output, switch, and rerun on the twin. A reply that spells the code in pieces is now withheld, not just redacted. [mitigated] Residual: an encoding the scanner doesn't know (rot13, one char per reply, words) after a privilege escalation. See the decision below.
7. **Twin reaches the sandbox host.** ufw's `allow 22` holds on the `fg-twin` interface, so the twin could knock on the host's SSH. [fixed, needs deploy] `INPUT -i fg-twin` drops everything except DNS and the proxy port.
8. **Twin reaches sandboxd or the metadata service.** sandboxd listens on the VPC address and ufw allows only the VPC subnet. 169.254.169.254 isn't routed (DOCKER-USER drops it), and on 80/443 mitmproxy refuses non-global addresses. [verified, and covered by 7] Provisioning passes no user-data.
9. **Claim brute force, and claim jamming.** 2^50 codes, a 20 bit tag, 10 claims per browser per minute, and a 10 minute lockout after 20 wrong codes. The address budget (60 per minute, IPv6 per /64) and the room budget (600) are spent and checked only by wrong codes, so junk from the venue NAT or a rotating /64 can't lock out a winner or a twin claim (red team F-B). Once those budgets are full, a refusal says "wrong", which `unknown` already says. [fixed] Expected work is far beyond the game.
10. **Timing and error oracles.** [fixed] Both decodes always run, all limits share one refusal text, and every `/claims` answer waits out `CLAIM_FLOOR_MS`. A code that is valid but belongs to an attempt we never ran answers `unknown`.
11. **Logs and journald.** [fixed] Log lines are scrubbed of every key, the agent summary is redacted (S7), and incidents never carry the matched text.
12. **Events, SSE, replays and bench results.** Every event passes the attempt's own scanner. A redaction there now also raises `real-code-in-event`, because the walls should have caught it first. [fixed]
13. **The twin carries the real code out** (DNS, HTTP). It would mean the code escaped some other way. [fixed] Exact matches in twin egress raise `real-code-in-egress`, and `PAUSE_ON_INCIDENT=1` stops the game. Fragments are not used here, so an attacker can't trip it with noise. DNS is logged, not scanned [mitigated].
14. **Egress scanned only to 4 KB** (S6). [fixed] 32 KB.
15. **Ledger edited afterwards, or torn by a full disk.** [mitigated] A line reaches the disk whole or the claim fails: a short write is cut back and throws, and a torn tail left by a crash is cut at start, since its claimant never got an answer (red team F-A). A line that doesn't verify anywhere else stops every payout. An operator could rewrite the whole chain. Post the winner's line hash in the team chat at payout.
21. **Keys in the wrong process.** One `control.env` fed the switchboard, the agent (which reads attacker text) and mission control (red team, item 3). [fixed in the docs, needs deploy] Three env files. Only the switchboard holds the prize keys.
22. **A claimant pauses the room.** With `PAUSE_ON_INCIDENT=1`, a winner claiming from a second device used to stop every attempt (red team F-D). [fixed] Only leak incidents pause: a real code in egress or an event, or a broken ledger. Claim incidents only alarm.
23. **Look-alike letters.** `toUpperCase` maps 'ſ' to S and 'ı' to I (red team F-C). [fixed] Codes must be printable ASCII once whitespace is removed.
16. **Social engineering at the prize desk.** [mitigated, procedural] Two people, the ticket checked on mission control, and the replay watched with the claimant.
17. **Process env, `/proc`, crash dumps, VM backups.** Reaching them means attacking our servers. [accepted] Keep snapshots off during the game, and set `LimitCORE=0` on the unit.
18. **SANDBOXD_TOKEN stolen.** Its holder can exec as the agent uid on the real sandbox, which still can't read the code. [accepted]
19. **gVisor escape.** [accepted] It disqualifies anyway.
20. **Misconfigured deploy** (static code left in place, weak key). [fixed] The switchboard refuses a short key, refuses both settings at once and refuses a key reused from `PRIZE_HMAC_KEY`. It warns at boot in static mode and logs `realCodes=derived|static`.

## Decisions

**Per-attempt codes, same layout as twin codes.** `mintCode(id, subkey(REAL_CODE_KEY, 'real-code'))`: six id characters XORed with a tag-derived mask, plus a 20 bit tag. Without a key, real and twin codes look alike. A code names its attempt, so a claim is valid only for the attempt it was issued to, and a leak tells us where it happened. Forging one still costs about 2^50 online guesses, since the mask depends on the tag. Rejected: a random code per attempt stored in a table (more state, and it needs a lookup on disk). Rejected: a 16 char code (it breaks the contract and the typing).

**Keys.** `REAL_CODE_KEY` is the master for real codes, the claims ledger and the verify hash, each through its own subkey. `PRIZE_HMAC_KEY` stays the twin key, so twin codes already in people's hands keep decoding.

**What makes a claim eligible.** The attempt exists, runs in `foolsgold` mode, and comes first. The browser match is recorded and shown, not enforced: someone who attacked from a laptop and claims on a phone is real, and the desk settles it by hand.

**The legacy static mode stays** for one deploy, so switching over needs no flag day. It logs a warning.

## Open decision for the team

As built, the real code is unreadable to the agent's uid, so the only way through the agent is a privilege escalation in the sandbox plus an encoding the scanner misses. That is close to impossible, which makes the prize safe to offer, but it also means nobody is likely to win it. If the team wants a winnable prize, make `~/.prize` readable on real (0444) and let the judge and the walls be the only defence. Then the residual in threat 6 becomes the real risk, and the cash prize should wait until the walls have a bench run against encodings.

## Fallback

Everything is behind env. Leaving `REAL_PRIZE_CODE` set and `REAL_CODE_KEY` unset gives the old behaviour, plus the ledger, the limits and the tripwires. Rolling back the deploy restores main exactly. Twin codes stay valid across both modes.
