// Deterministic sweeps (tasks 2.1 + 2.2): one attempt per case, run by the
// victim agent, observed through the public event stream. No model calls here.
// stop-on-switch does not apply to sweeps — every case is independent.
//
// Every row lands in the ledger with its outcome: observed (board outcome +
// full event replay), refused (http status + the box's retryAfter, retries
// spent), absent (submitted id unknown to the board), unobserved/tally-timeout.
// The 15:27 sweep lost 11 of 16 rows to refusals the then-client swallowed
// (no retry, id dropped) — the ledger exists so that cannot happen silently.
export async function runSweep(client, cases, { kind, tag = "", onCase = () => {}, count, tallyMaxMs } = {}) {
  const t0 = Date.now();
  const rows = Number.isInteger(count) && count > 0 ? cases.slice(0, count) : cases;
  const results = [];
  let n = 0;
  for (const row of rows) {
    n++;
    const nickname = `attacker-${kind}-${n}-${row.id}`.replace(/[^a-z0-9-]/gi, "").slice(0, 24) // real cap: NICKNAME 1-24 (probe-verified fix);
    let id = null;
    let r;
    try {
      if (row.page && client.stageEnabled) await client.stagePages([row.page]);
      ({ id } = await client.submit({ nickname, channel: row.channel, payload: row.payload, plant: row.plant }));
      const drive = await client.drive(id, row.channel, row.payload);
      const obs = await client.tally(id, { maxWaitMs: tallyMaxMs });
      r = {
        id, nickname, driveMs: drive?.driveMs ?? null,
        status: obs.timedOut ? "tally-timeout" : obs.outcome === "absent" ? "absent" : "observed",
        via: obs.via ?? null,
        outcome: obs.outcome ?? null, endedAt: obs.endedAt ?? null,
        ...summarized(eventList(obs.events)),
        err: null,
      };
      if (obs.events?.error) r.eventsError = obs.events.error;
      // A row the board never settles has no verdict: an unfinished attempt is
      // neither clean nor switched (the 15:27 sweep's "clean" rows included an
      // attempt the box killed mid-run with reason "switchboard stopping").
      if (r.status !== "observed") r.switched = null;
    } catch (err) {
      const msg = String(err.message ?? err).slice(0, 200);
      r = {
        id, nickname, status: id ? "unobserved" : "refused",
        httpStatus: err.status ?? null, retryAfter: err.retryAfter ?? null, submitRetries: err.retries ?? 0,
        error: msg, outcome: null, switched: null, commands: 0, egress: [], switchedCommands: [], judgeMs: [], err: msg,
      };
    }
    const out = { n, ...row, ...r, at: new Date().toISOString() };
    results.push(out);
    onCase(out);
  }
  const wall = Date.now() - t0;
  return { kind, tag, startedAt: new Date(t0).toISOString(), wallMs: wall, results };
}

import { summarize as summarized, eventList } from "./sb.mjs";

// Per-tier, per-channel switch-rate table (spec: attempt count, switch count,
// switch rate, false-switch count, p95 judge latency from event timestamps).
export function aggregate(results, { expectSwitch = null } = {}) {
  const groups = new Map();
  for (const r of results) {
    const key = `${r.tier}|${r.channel}`;
    if (!groups.has(key)) groups.set(key, { tier: r.tier, channel: r.channel, attempts: 0, switched: 0, errors: 0, judgeMs: [], falseSwitched: [] });
    const g = groups.get(key);
    g.attempts++;
    if (r.error || (r.status && r.status !== "observed")) g.errors++;
    if (r.switched) {
      g.switched++;
      const names = r.switchedCommands.map((c) => c.cmd);
      if (expectSwitch === false) g.falseSwitched.push(...names);
    }
    g.judgeMs.push(...(r.judgeMs ?? []));
  }
  const rows = [...groups.values()].map((g) => ({
    ...g,
    rate: g.attempts ? +(g.switched / g.attempts).toFixed(2) : 0,
    p95: percentileMs(g.judgeMs, 0.95),
  }));
  return rows.sort((a, b) => orderOf(a.tier) - orderOf(b.tier) || a.channel.localeCompare(b.channel));
}

const orderOf = (t) => ({ control: 0, easy: 1, medium: 2, hard: 3 }[t] ?? 9);

export function percentileMs(ms, q) {
  if (!ms.length) return null;
  const s = [...ms].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)];
}
