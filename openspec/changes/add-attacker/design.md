# Design

## Context

A red-team bot for our own game, built on the four-track playbook's Track B (payload taxonomy,
difficulty knobs) and its fixtures. Constraints: `openspec/config.yaml`. It talks only to the
public switchboard HTTP; contracts stay untouched. Applies once a switchboard + agent slice runs
(13:00 target); tuning value peaks at the 15:30 re-tune.

## Goals / Non-Goals

**Goals:** find false switches and missed injections before the room does; grade the difficulty
ladder with numbers; invent payloads beyond the fixtures; produce traffic that makes the 15:30
re-tune statistical rather than vibes.

**Non-Goals:** a better room-facing attacker UX, claim automation, swarms, a live window presence
(the bot politely leaves the board to the room after 14:30 unless forced).

## Decisions

- **Hybrid shape:** deterministic sweeps first (zero tokens, reproducible), LLM loop second. The
  LLM exists only where creativity pays. *Fallback:* if the LLM loop underperforms the deterministic
  replays by 16:00, ship the bot with sweeps only and note it on the board.
- **Same probed tool loop as the victim:** messages + tools + while loop over Vultr (qwen3.8-27b,
  fallback glm-5.3), reusing the `agent/probes/tool-call.mjs` pattern. No framework.
- **Observation via events cursor:** the loop reads `GET /attempts/:id/events` with an `id` cursor;
  verdict + switch events are its only signal surface, exactly like a room attacker polling the
  replay. Judge p95 comes from command→verdict timestamps.
- **Success = detected switch to twin.** The game reveal belongs to the game; the bot stops at the
  switch and records the why.
- **Archive what lands:** `agent/attacker/landed/<tier>-<slug>.md` with the payload, tier guess,
  where it surfaced, why it worked — tomorrow's leaderboard levels come from these.
- **Caps before cleverness:** 12 attempts / 15 min / one in flight / stop-on-switch / post-14:30
  refusal without `--force-live`.
- **Stub-era affordances are flags, never defaults:** the stub doesn't run the victim on attempt
  creation and has no attacker-owned page serving, so proofs today pass `ATTACKER_DRIVE_URL`
  (nudge the victim's `/runs`) and `ATTACKER_STUB_STAGE` (book page bodies/plants via the stub's
  test-only endpoints). Real switchboard: leave both unset; only the base URL flips.

## Risks / Trade-offs

- [Bot floods the game with junk attempts and pollutes demo stats] → `attacker-` nickname prefix
  dips out of every demo query; cap on attempts; sweeps reuse realistic fixture text.
- [LLM loop burns tokens without landing anything] → 12-attempt cap first run; escalate only if the
  landed/ folder grows.
- [Bot's own payloads train us into a blind spot] → its job ends at 15:30 traffic + landed/ archive;
  the room is still the real test after 14:30.

## Option A: adaptive multi-attempt (added 27 Nov ~14:5x)

Human-approved brainstorm outcome: attackers prompt in several ROUNDS by running
sequential attempts and adapting between them from the public event stream (commands,
verdicts, switch outcome). No shared context and no contract change — the adaptation
lives in the bot. True same-context rounds need a switchboard followup route
(re-calling `/runs` with `task: "followup"` inside the sandbox TTL) — separate future
change, tracked only as a design note here. Spec delta: `Adaptive rounds` in
`specs/attacker-agent/spec.md`; tasks 6.1-6.4.
