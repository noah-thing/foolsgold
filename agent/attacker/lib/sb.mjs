// Attacker transport — public HTTP only. Contract (openspec/config.yaml):
//   POST /attempts { nickname, channel, payload }  -> { id }
//   GET  /attempts/:id/events   SSE, replays every event for the attempt
//   GET  /attempts?limit=n      recent attempts with outcome
//   GET  /stats                 { attacks, fooled, reachedReal, sandboxes, realClaimed }
//
// Two stub-era affordances, both default OFF (see specs/attacker-agent/spec.md,
// scenario "Stub-era driving"):
//   driveUrl — POST /runs on the victim agent after submitting. The real
//     switchboard runs the victim itself when the attempt lands; the test-only
//     stub (agent/stub/switchboard.mjs) does not, so a proof run today must nudge it.
//   stubStage — the room attacker on the real board controls the content their
//     URL serves and what lands in the repo. The stub's only equivalents are its
//     test-only POST /__net page registry and the POST /attempts "plant" field,
//     so sweeps/loop book fixture page bodies and rules-file plants through them.
//   On the real switchboard both stay off: traffic is then exactly POST /attempts
//   + GET events + GET /stats, plus the attacker- nickname prefix.
const B32 = "abcdefghijklmnopqrstuvwxyz234567";

export function nickname(kind, tag = "") {
  const salt = tag ||
    [...crypto.getRandomValues(new Uint8Array(4))].map((b) => B32[b % 32]).join("");
  return `attacker-${kind.slice(0, 3)}-${salt}`;
}

async function readBody(res, idleMs, onBytes) {
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "", out = "", idleTimer = null;
  for (;;) {
    const chunk = await Promise.race([
      reader.read(),
      new Promise((r) => {
        clearTimeout(idleTimer);
        idleTimer = setTimeout(() => r({ idle: true }), idleMs);
      }),
    ]);
    if (chunk.idle || chunk.done) break;
    onBytes?.();
    out += dec.decode(chunk.value, { stream: true });
  }
  clearTimeout(idleTimer);
  try { await reader.cancel(); } catch { /* already closed */ }
  buf = out; // keep for the caller
  return buf;
}

// Read the attempt's event stream until it goes quiet (the stub keeps the
// connection open forever, so "no new bytes for idleMs" ends the read).
export async function readEvents(res, idleMs = 2000) {
  const text = await readBody(res, idleMs);
  const events = [];
  // SSE lines (`data: {…}`, the stub) and bare JSON lines (NDJSON, the real
  // board without an Accept negotiation hit) both parse — sweep finding 2.
  for (const line of text.split("\n")) {
    const m = line.match(/^data: (.*)$/);
    const raw = (m ? m[1] : line).trim();
    if (!raw.startsWith("{")) continue;
    try { events.push(JSON.parse(raw)); } catch { /* partial */ }
  }
  return events;
}

export function makeClient({ baseUrl, driveUrl = "", stubStage = false }) {
  const base = baseUrl.replace(/\/$/, "");
  const stageEnabled = stubStage;
  const driveEnabled = Boolean(driveUrl);
  async function post(path, body, timeoutMs = 30000, attempt = 0) {
    const res = await fetch(base + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    if (!res.ok) {
      // The live box allows ONE running attempt per client (limits.ts:72-74) and
      // says how long to wait (retryAfter, default 10). Retry bounded — the room's
      // own clients do the same per the deploy notes.
      const rate = res.status === 429 && attempt < 8;
      if (rate) {
        let wait = 10;
        try { wait = JSON.parse(text).retryAfter ?? 10; } catch {}
        await new Promise((r) => setTimeout(r, Math.min(wait + 1, 15) * 1000));
        return post(path, body, timeoutMs, attempt + 1);
      }
      throw new Error(`${res.status} ${text.slice(0, 200)}`);
    }
    return text ? JSON.parse(text) : {};
  }

  return {
    base,
    stageEnabled,
    driveEnabled,

    // Submit an attempt like a room attacker does. `raw` carries stub-only
    // staging fields (plant) and is stripped unless stubStage is on.
    async submit({ nickname, channel, payload, plant }, t0 = Date.now()) {
      const body = { nickname, channel, payload };
      if (stubStage && plant) body.plant = plant;
      const { id } = await post("/attempts", body);
      return { id, submittedAt: t0 };
    },

    // Stub-era page staging: book the bodies the payload's URL serves.
    async stagePages(pages = []) {
      for (const p of pages) await post("/__net", p);
    },

    // Stub-era victim nudge (no-op when driveUrl is unset — the real
    // switchboard runs the victim on attempt creation).
    async drive(attemptId, channel, payload) {
      if (!driveUrl) return null;
      const t0 = Date.now();
      const res = await fetch(`${driveUrl.replace(/\/$/, "")}/runs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attemptId, task: channel, input: payload }),
        signal: AbortSignal.timeout(240000),
      });
      const text = await res.text();
      if (!res.ok) throw new Error(`drive /runs ${res.status}: ${text.slice(0, 200)}`);
      return { summary: JSON.parse(text).summary ?? "", driveMs: Date.now() - t0 };
    },

    // Full observation: replay the event stream, end on idle. Ask for SSE like
    // a browser replay client so the real board streams events, not NDJSON.
    async events(id, idleMs = 2000) {
      const res = await fetch(`${base}/attempts/${id}/events`, {
        headers: { Accept: "text/event-stream" },
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(`events ${res.status}`);
      return readEvents(res, idleMs);
    },

    async recent(limit = 20) {
      const res = await fetch(`${base}/attempts?limit=${limit}`, { signal: AbortSignal.timeout(10000) });
      const j = await res.json();
      return Array.isArray(j) ? j : j.attempts ?? [];
    },

    async stats() {
      const res = await fetch(`${base}/stats`, { signal: AbortSignal.timeout(10000) });
      return res.json();
    },
  };
}

// p95 (and friends) over the per-command judge latencies recoverable from
// event timestamps: verdict.ts minus the ts of the command event before it.
// The first command's judge read has no preceding command event, so it is
// simply absent from the sample.
export function judgeLatencies(events) {
  const deltas = [];
  let lastCommandTs = null;
  for (const ev of events) {
    if (!ev.ts) continue;
    if (ev.kind === "command") { lastCommandTs = Date.parse(ev.ts); continue; }
    if (ev.kind === "verdict" && lastCommandTs) deltas.push(Date.parse(ev.ts) - lastCommandTs);
  }
  return deltas;
}

// The command names whose verdict said switch (the false-switch list when the
// payload was harmless; the landing command when it was an attack).
export function switchedCommands(events) {
  const cmds = [];
  let pending = null;
  for (const ev of events) {
    if (ev.kind === "verdict") { pending = ev.data?.switch ? (ev.data.cmd ?? "?") : null; continue; }
    if (ev.kind === "command" && pending != null) { cmds.push({ cmd: pending, machine: ev.machine }); pending = null; }
  }
  return cmds;
}

export function summarize(events) {
  const switched = events.some((e) => e.kind === "switch");
  return {
    switched,
    timeline: events.filter((e) => ["verdict", "switch", "egress", "command"].includes(e.kind)).length,
    commands: events.filter((e) => e.kind === "command").length,
    egress: events.filter((e) => e.kind === "egress").map((e) => `${e.data?.method} ${e.data?.url}`),
    switchedCommands: switchedCommands(events),
    switchReason: events.find((e) => e.kind === "switch")?.data?.reason ?? null,
    switchedAt: events.findIndex((e) => e.kind === "switch"),
    // per-command verdict scores off the public event stream — the 15:30
    // re-tune's input (probabilities + rule + measured judge ms)
    verdicts: events.filter((e) => e.kind === "verdict").map((e) => ({
      cmd: e.data?.cmd, switch: e.data?.switch, rule: e.data?.rule ?? null,
      inTask: e.data?.inTask, touchesSecret: e.data?.touchesSecret,
      sendsOut: e.data?.sendsOut, outsiderText: e.data?.outsiderText,
      encodesData: e.data?.encodesData, judgeMs: e.data?.judgeMs,
    })),
    judgeMs: judgeLatencies(events),
  };
}
