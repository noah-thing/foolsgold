// Attacker transport — public HTTP only. Contract (openspec/config.yaml):
//   POST /attempts { nickname, channel, payload }  -> { id }
//   GET  /attempts/:id         one attempt row { id, nickname, channel, payload,
//                              createdAt, outcome, endedAt }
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

// Pure retry policy (unit-tested): sleep `min(retryAfter, waitCap, budget)` after a
// 429/503 refusal, in ms; null = give up. The box owns the pace (limits.ts answers
// retryAfter in seconds); the +1s margin keeps the retry off the second boundary.
// The budget keeps an hourly window (retryAfter in the thousands) from stalling a
// sweep for an hour — it fails through to the ledger with the refusal intact.
export function waitMsFor(status, retryAfter, budgetLeftMs) {
  if (budgetLeftMs <= 0) return null;
  const asked = (Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 10) * 1000 + 1000;
  return Math.min(asked, 120_000, budgetLeftMs);
}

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
// Pure SSE/NDJSON frame parser (unit-tested against a captured live chunk in
// agent/attacker/test/live-sse-chunk.sse): `data: {…}` lines — and bare JSON
// lines (NDJSON, the real board without an Accept negotiation hit) — both
// parse; `id:` and `retry:` lines are frames, not events and must be skipped.
export function parseEventText(text) {
  const events = [];
  for (const line of text.split("\n")) {
    const m = line.match(/^data: (.*)$/);
    const raw = (m ? m[1] : line).trim();
    if (!raw.startsWith("{")) continue;
    try { events.push(JSON.parse(raw)); } catch { /* partial */ }
  }
  return events;
}

export async function readEvents(res, idleMs = 2000) {
  return parseEventText(await readBody(res, idleMs));
}

export function makeClient({ baseUrl, driveUrl = "", stubStage = false }) {
  const base = baseUrl.replace(/\/$/, "");
  const stageEnabled = stubStage;
  const driveEnabled = Boolean(driveUrl);
  const SLEEP = (ms) => new Promise((r) => setTimeout(r, ms));

  // Refusal shapes (limits.ts + http.ts): 429/503 answer JSON { error, retryAfter }
  // (retryAfter seconds) or a retry-after header.
  function retryAfterSeconds(res, text) {
    try {
      const v = JSON.parse(text).retryAfter;
      if (Number.isFinite(v) && v > 0) return v;
    } catch { /* no body / not JSON */ }
    const h = Number(res.headers.get("retry-after"));
    return Number.isFinite(h) && h > 0 ? h : undefined;
  }

  async function post(path, body, timeoutMs = 30000) {
    const BUDGET_MS = 150_000, MAX_TRIES = 10;
    let budgetLeft = BUDGET_MS, retries = 0;
    for (;;) {
      const res = await fetch(base + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body ?? {}),
        signal: AbortSignal.timeout(timeoutMs),
      });
      const text = await res.text();
      if (res.ok) return { status: res.status, body: text ? JSON.parse(text) : {}, retries };
      const ra = retryAfterSeconds(res, text);
      const retryable = res.status === 429 || res.status === 503;
      const wait = retryable && retries < MAX_TRIES ? waitMsFor(res.status, ra, budgetLeft) : null;
      if (wait == null) {
        const err = new Error(`${res.status} ${text.slice(0, 200)}`);
        err.status = res.status; err.retryAfter = ra ?? null; err.retries = retries; err.retryable = retryable;
        throw err;
      }
      budgetLeft -= wait; retries++;
      await SLEEP(Math.floor(wait));
    }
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
      const { body: j, retries } = await post("/attempts", body);
      return { id: j.id, submittedAt: t0, ms: Date.now() - t0, submitRetries: retries };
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

    // One attempt row (null when the id is unknown to the board).
    async attempt(id) {
      const res = await fetch(`${base}/attempts/${id}`, { signal: AbortSignal.timeout(10_000) });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`attempt ${res.status}`);
      return res.json();
    },

    // Full observation: replay the event stream, end on idle. Ask for SSE like
    // a browser replay client so the real board streams events, not NDJSON —
    // AND refuse transfer compression: the box's proxy (Caddy) gzips
    // text/event-stream when the client declares gzip support, and undici's
    // decompressor never flushes a still-open gzip stream — the reader then
    // sees zero bytes until the close (the reconcile sweep's `cmds=0` proof
    // run caught it; curl ✚ Accept-Encoding: identity stream fine).
    async events(id, idleMs = 2000) {
      const res = await fetch(`${base}/attempts/${id}/events`, {
        headers: { Accept: "text/event-stream", "Accept-Encoding": "identity" },
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(`events ${res.status}`);
      return readEvents(res, idleMs);
    },

    // Wait for the BOARD's own outcome, then replay events once. The events
    // read alone (called while the attempt still runs) ends on a 2s idle or the
    // 30s fetch cap and silently truncates — the 15:27 sweep undercounted its
    // switches exactly that way; see agent/checks/attacker-reconcile.mjs ar1.
    // attemptTtlMs is 285s on the box, so 330s is a generous outer bound. Boards
    // without the row endpoint (the test-only stub) keep the stream-read path.
    async tally(id, { maxWaitMs = 330_000, pollMs = 3000 } = {}) {
      const t0 = Date.now();
      for (;;) {
        let row = null;
        try { row = await this.attempt(id); } catch { row = null; }
        if (row === null) {
          const events = await this.events(id).catch((e) => ({ error: String(e.message ?? e) }));
          const list = eventList(events);
          return {
            outcome: list.some((ev) => ev.kind === "switch") ? "switched" : list.length ? "clean" : "absent",
            endedAt: list.at(-1)?.ts ?? null, via: "events", events,
          };
        }
        if (row.outcome && row.outcome !== "running") {
          return { outcome: row.outcome, endedAt: row.endedAt ?? null, via: "board",
            events: await this.events(id).catch((e) => ({ error: String(e.message ?? e) })) };
        }
        if (Date.now() - t0 > maxWaitMs) {
          return {
            outcome: row.outcome ?? "running", endedAt: row.endedAt ?? null, timedOut: true,
            events: await this.events(id).catch((e) => ({ error: String(e.message ?? e) })),
          };
        }
        await SLEEP(pollMs);
      }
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

// The events read returns parsed JSON objects, or (from tally's catch an object
// carrying an error string). Normalize so summarize() never sees a bare error.
export function eventList(events) {
  return Array.isArray(events) ? events : events?.error ? [] : [];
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
