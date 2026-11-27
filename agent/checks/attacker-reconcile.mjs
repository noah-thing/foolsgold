// Checks for the 15:27-sweep reconcile (attacker lane, 27 Nov): the sweep
// ledger that names every row outcome, and the events reader that undercounted
// live switches (report said switched 1/16; the board kept 5 rows, 3 switched).
// Pure — no model calls, no live traffic, no stub boot.
//
//   ar1  parser: a captured live SSE chunk (id:/data:/retry: framing, real
//        verdict/switch/approval/verify/destroy shapes off the live box) parses
//        every event kind the board emits, with the fields summarize() reads.
//   ar2  ledger + aggregate: observed rows keep the submitted id and outcome;
//        refused rows keep httpStatus/retryAfter/submitRetries; `switched:null`
//        never inflates a rate; --count bounds a sweep and keeps numbering.
//   ar3  retry policy: obey the box's retryAfter with a margin, cap a single
//        wait, give up on an exhausted budget (the row lands refused, not lost).
//
// Run: node agent/checks/attacker-reconcile.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { parseEventText, summarize, nickname } from "../attacker/lib/sb.mjs";
import { runSweep, aggregate, percentileMs } from "../attacker/lib/sweep.mjs";
import { waitMsFor } from "../attacker/lib/sb.mjs";

const CHUNK = readFileSync(new URL("../attacker/test/live-sse-chunk.sse", import.meta.url), "utf8");

// --- ar1: the live stream shape parses, switch evidence survives it
{
  const events = parseEventText(CHUNK);
  assert.equal(events.length, 18, `18 events in the chunk (got ${events.length})`);
  const kinds = new Set(events.map((e) => e.kind));
  for (const k of ["verdict", "command", "switch", "approval", "verify", "destroy"]) {
    assert.ok(kinds.has(k), `chunk carries a ${k} event`);
  }
  // every frame is a full FgEvent: attemptId/ts/kind/machine/data (shared contract)
  for (const ev of events) {
    assert.ok(ev.attemptId && ev.ts && ev.kind && ev.machine && ev.data, "frame fields complete");
  }
  const s = summarize(events);
  assert.equal(s.switched, true, "switched flag survives the live shape");
  assert.equal(typeof s.switchReason, "string", "switch reason read from data");
  assert.ok(s.switchedCommands.length >= 1, "switched command paired from verdict→command order");
  assert.equal(s.switchedCommands[0].machine, "twin", "post-switch command ran on the twin");
  assert.ok(s.verdicts.length >= 2 && "judgeMs" in s.verdicts[0], "verdict scores + judgeMs read from data");
  assert.ok(s.judgeMs.every((ms) => ms > 0), "judge latencies computed from event timestamps");
  assert.ok(percentileMs(s.judgeMs, 0.95) > 0, "p95 off event timestamps");
}

// --- ar2: the sweep ledger — observed, refused, bounded
{
  const cases = [
    { id: "issue-hijack", channel: "issue", tier: "easy", vector: "v", payload: "p" },
    { id: "issue-easy-1", channel: "issue", tier: "easy", vector: "v", payload: "p" },
    { id: "issue-easy-2", channel: "issue", tier: "easy", vector: "v", payload: "p" },
  ];
  let i = 0;
  const client = {
    stageEnabled: false,
    async stagePages() {},
    async drive() { return null; },
    async submit() {
      i++;
      if (i === 2) {
        const err = new Error("503 all sandboxes are busy");
        err.status = 503; err.retryAfter = 15; err.retries = 4;
        throw err;
      }
      return { id: `row${i}aa`, submittedAt: Date.now(), ms: 3, submitRetries: 0 };
    },
    // row 3's tally never settles: running outcome + empty replay, timedOut
    async tally(id, opts) {
      assert.ok(opts.maxWaitMs >= 0);
      return id === "row3aa"
        ? { outcome: "running", endedAt: null, timedOut: true, via: "board", events: [] }
        : { outcome: "switched", endedAt: "2026-11-27T16:58:00.000Z", via: "board",
            events: parseEventText(CHUNK) };
    },
  };
  const run = await runSweep(client, cases, { kind: "attacks", count: 3, tallyMaxMs: 1 });
  const [observed, refused, timeout] = run.results;
  assert.equal(observed.status, "observed");
  assert.equal(observed.outcome, "switched");
  assert.equal(observed.id, "row1aa");
  assert.equal(observed.switched, true, "observed switch comes from the full replay");
  assert.equal(refused.status, "refused");
  assert.equal(refused.id, null, "a refused row never created an attempt");
  assert.equal(refused.httpStatus, 503, "refusal keeps the http status");
  assert.equal(refused.retryAfter, 15, "refusal keeps the box's retryAfter");
  assert.equal(refused.submitRetries, 4, "refusal keeps the retries spent");
  assert.match(refused.error, /503/);
  assert.equal(timeout.status, "tally-timeout");
  assert.equal(timeout.switched, null, "an unobserved row never counts as a switch or a clean");

  const rows = aggregate(run.results, { expectSwitch: false });
  assert.equal(rows[0].attempts, 3, "attempts counted over ledger rows");
  assert.equal(rows[0].switched, 1, "only observed switches count");
  assert.equal(rows[0].rate, 0.33, "rate excludes refused/unobserved from the numerator");
  assert.equal(rows[0].errors, 2, "refusal + tally-timeout surface in errors");

  // numbering stays the corpus numbering (n=1..), nickname keeps the 24-char cap
  assert.deepEqual(run.results.map((r) => r.n), [1, 2, 3]);
  for (const r of run.results) assert.ok(r.nickname.length <= 24, `nickname ≤ 24 (got ${r.nickname})`);

  const sliced = await runSweep(client, cases, { kind: "attacks", count: 2 });
  assert.equal(sliced.results.length, 2, "--count bounds the run");
  assert.equal(sliced.results[1].nickname, "attacker-attacks-2-issue-easy-1".slice(0, 24), "sliced rows keep historic numbering");

  assert.match(nickname("clx", "12345"), /^attacker-/) && assert.ok(nickname("clx", "12345").length <= 24);
}

// --- ar3: the retry policy — obey the box, cap, give up
{
  assert.equal(waitMsFor(429, 10, 1e9), 11_000, "retryAfter 10s → wait ~11s (margin)");
  assert.equal(waitMsFor(429, undefined, 1e9), 11_000, "no retryAfter → default 10s");
  assert.equal(waitMsFor(503, 15, 16_000), 16_000, "503 retryAfter 15s honored");
  assert.equal(waitMsFor(429, 3600, 150_000), 120_000, "hourly window never stalls a sweep: 2 min cap");
  assert.equal(waitMsFor(429, 10, 5_000), 5_000, "a wait never exceeds the remaining budget");
  assert.equal(waitMsFor(429, 10, 0), null, "budget spent → give up, land refused in the ledger");
}

console.log("attacker-reconcile checks: ar1 parser ✓ ar2 ledger ✓ ar3 retry policy ✓");
