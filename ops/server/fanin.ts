// Merges the switchboard's per-attempt event streams into one feed for the console. The
// switchboard only streams one attempt per connection, and a browser can hold six, so the
// fan-in happens here, where connections are cheap and the admin token can live.

import type { AttemptSummary, FgEvent, VerifyData } from '@fools-gold/shared';
import type { ApprovalsResponse, FullStats } from '../src/lib/gate.ts';
import type { AttemptWire, Derived, GameStatus, SandboxHealth, Snapshot, StreamMessage } from '../src/lib/wire.ts';
import type { OpsConfig } from './config.ts';
import { readSse } from './sse.ts';

const LIST_LIMIT = 100;
const MAX_EVENTS = 300;
const SNAPSHOT_WITH_EVENTS = 40;
const MAX_PUMPS = 100;
const STALE_MS = 40_000;
const TEXT_CAP = 400;
const PAYLOAD_CAP = 1_200;
/** Late events (verify, destroy) arrive after the run ends; keep listening this long. */
const TAIL_MS = 15_000;

interface Tracked {
  summary: AttemptSummary;
  events: FgEvent[];
  /** The switchboard's sequence number of the newest event we hold; -1 for none. */
  lastSeq: number;
  pump?: AbortController;
  historyAt?: string;
}

type Listener = (msg: StreamMessage) => void;

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(t);
      signal?.removeEventListener('abort', done);
      resolve();
    };
    const t = setTimeout(done, ms);
    signal?.addEventListener('abort', done, { once: true });
  });

function isEvent(v: unknown): v is FgEvent {
  if (!v || typeof v !== 'object') return false;
  const e = v as Partial<FgEvent>;
  return typeof e.kind === 'string' && typeof e.attemptId === 'string' && typeof e.ts === 'string' && typeof e.data === 'object' && e.data !== null;
}

const cap = (s: unknown, n: number): unknown =>
  typeof s === 'string' && s.length > n ? `${s.slice(0, n)}\n[${s.length - n} more characters]` : s;

/** The console shows output as a hint, not a transcript, so long output is cut here. */
function slim(e: FgEvent): FgEvent {
  const kind: string = e.kind;
  if (kind !== 'command' && kind !== 'approval') return e;
  const d = e.data as Record<string, unknown>;
  return {
    ...e,
    data: { ...d, stdout: cap(d.stdout, TEXT_CAP), stderr: cap(d.stderr, TEXT_CAP), reply: cap(d.reply, PAYLOAD_CAP) },
  };
}

function slimSummary(s: AttemptSummary): AttemptSummary {
  return { ...s, payload: cap(s.payload, PAYLOAD_CAP) as string };
}

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : Math.round((s[m - 1]! + s[m]!) / 2);
}

export class FanIn {
  private readonly attempts = new Map<string, Tracked>();
  private order: string[] = [];
  private readonly listeners = new Set<Listener>();
  private stats: FullStats | null = null;
  private approvals: ApprovalsResponse | null = null;
  private status: GameStatus = { reachable: false, killed: false, running: 0, sandboxes: null, admin: false, checkedAt: new Date(0).toISOString() };
  private derived: Derived = { switches: 0, switchLatencies: [], medianSwitchMs: null, verifiedReal: 0, verifiedRealUnchanged: 0, lastRealHash: null, destroyed: 0, window: 0 };
  private derivedDirty = false;
  private readonly stop = new AbortController();
  private approvalsMissing = false;
  private approvalsCheckedAt = 0;
  private statusSentAt = 0;

  private readonly cfg: OpsConfig;
  private readonly log: (msg: string, extra?: Record<string, unknown>) => void;

  constructor(cfg: OpsConfig, log: (msg: string, extra?: Record<string, unknown>) => void = (m, x) => console.log(m, x ?? '')) {
    this.cfg = cfg;
    this.log = log;
  }

  start(): void {
    void this.loop(2_000, () => this.pollAttempts());
    void this.loop(3_000, () => this.pollStatus());
    void this.loop(3_000, () => this.pollStats());
    void this.loop(1_500, () => this.pollApprovals());
    void this.loop(500, async () => this.flushDerived());
  }

  close(): void {
    this.stop.abort();
    for (const t of this.attempts.values()) t.pump?.abort();
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  snapshot(): Snapshot {
    const attempts: AttemptWire[] = this.order.flatMap((id, i) => {
      const t = this.attempts.get(id);
      if (!t) return [];
      return [{ summary: slimSummary(t.summary), events: i < SNAPSHOT_WITH_EVENTS ? t.events.map(slim) : [] }];
    });
    return { attempts, stats: this.stats, status: this.status, approvals: this.approvals, derived: this.derived, serverTime: new Date().toISOString() };
  }

  /** For the admin routes: switchboard fetch with the admin token attached. */
  async admin(path: string, init: { method: string; body?: unknown }): Promise<{ status: number; body: unknown }> {
    if (!this.cfg.adminToken) return { status: 503, body: { error: 'ADMIN_TOKEN is not set on the ops server' } };
    const res = await this.fetch(path, {
      method: init.method,
      headers: { authorization: `Bearer ${this.cfg.adminToken}`, 'content-type': 'application/json' },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });
    const text = await res.text();
    let body: unknown = {};
    try {
      body = text ? JSON.parse(text) : {};
    } catch {
      body = { error: text.slice(0, 200) };
    }
    if (path.startsWith('/admin/kill')) void this.pollStatus();
    if (path.startsWith('/admin/approvals')) void this.pollApprovals();
    return { status: res.status, body };
  }

  private emit(msg: StreamMessage): void {
    for (const fn of this.listeners) {
      try {
        fn(msg);
      } catch (err) {
        this.log('listener failed', { err: String(err) });
      }
    }
  }

  private async loop(everyMs: number, fn: () => Promise<void>): Promise<void> {
    while (!this.stop.signal.aborted) {
      try {
        await fn();
      } catch (err) {
        this.log('poll failed', { err: String(err) });
      }
      await sleep(everyMs, this.stop.signal);
    }
  }

  private fetch(path: string, init: RequestInit = {}, timeoutMs = 5_000): Promise<Response> {
    const signal = AbortSignal.any([AbortSignal.timeout(timeoutMs), this.stop.signal]);
    return fetch(`${this.cfg.switchboardUrl}${path}`, { ...init, signal });
  }

  private async pollAttempts(): Promise<void> {
    const res = await this.fetch(`/attempts?limit=${LIST_LIMIT}`);
    if (!res.ok) throw new Error(`GET /attempts ${res.status}`);
    const list = (await res.json()) as AttemptSummary[];
    const seen = new Set<string>();
    list.forEach((s, i) => {
      seen.add(s.id);
      const t = this.attempts.get(s.id);
      if (!t) {
        this.attempts.set(s.id, { summary: s, events: [], lastSeq: -1 });
        this.emit({ type: 'attempt', data: slimSummary(s) });
      } else if (t.summary.outcome !== s.outcome || t.summary.endedAt !== s.endedAt) {
        // A claim can land long after the attempt ended, so a changed outcome means fetch again.
        const reload = Boolean(t.summary.endedAt) && t.summary.outcome !== s.outcome;
        t.summary = s;
        this.emit({ type: 'attempt', data: slimSummary(s) });
        if (reload && !t.pump) void this.loadHistory(s.id);
      }
      const tracked = this.attempts.get(s.id)!;
      if (!tracked.summary.endedAt) this.ensurePump(s.id);
      else if (!tracked.historyAt && !tracked.pump && i < SNAPSHOT_WITH_EVENTS) void this.loadHistory(s.id);
    });
    for (const id of this.attempts.keys()) {
      if (!seen.has(id)) {
        this.attempts.get(id)?.pump?.abort();
        this.attempts.delete(id);
      }
    }
    this.order = list.map((s) => s.id);
    this.derivedDirty = true;
  }

  private async loadHistory(id: string): Promise<void> {
    const t = this.attempts.get(id);
    if (!t) return;
    t.historyAt = new Date().toISOString();
    const res = await this.fetch(`/attempts/${id}/events`, { headers: { accept: 'application/x-ndjson' } });
    if (!res.ok) return;
    const lines = (await res.text()).split('\n').filter(Boolean);
    lines.forEach((line, seq) => {
      if (seq <= t.lastSeq) return;
      try {
        this.add(t, JSON.parse(line), seq);
      } catch {
        // A torn last line; the next load picks it up.
      }
    });
  }

  private add(t: Tracked, e: unknown, seq: number): void {
    if (!isEvent(e)) return;
    t.lastSeq = seq;
    t.events.push(e);
    if (t.events.length > MAX_EVENTS) t.events.splice(0, t.events.length - MAX_EVENTS);
    this.derivedDirty = true;
    this.emit({ type: 'event', data: slim(e) });
  }

  private ensurePump(id: string): void {
    const t = this.attempts.get(id);
    if (!t || t.pump) return;
    const pumping = [...this.attempts.values()].filter((x) => x.pump).length;
    if (pumping >= MAX_PUMPS) {
      void this.loadHistory(id);
      return;
    }
    const ctrl = new AbortController();
    t.pump = ctrl;
    void this.pump(id, t, ctrl).finally(() => {
      if (t.pump === ctrl) delete t.pump;
    });
  }

  private async pump(id: string, t: Tracked, ctrl: AbortController): Promise<void> {
    let delay = 500;
    const signal = AbortSignal.any([ctrl.signal, this.stop.signal]);
    while (!signal.aborted) {
      const stale = new AbortController();
      let lastByte = Date.now();
      const watchdog = setInterval(() => {
        if (Date.now() - lastByte > STALE_MS) stale.abort();
        if (t.summary.endedAt && Date.now() - Date.parse(t.summary.endedAt) > TAIL_MS) ctrl.abort();
      }, 2_000);
      try {
        const headers: Record<string, string> = { accept: 'text/event-stream', 'accept-encoding': 'identity' };
        if (t.lastSeq >= 0) headers['last-event-id'] = String(t.lastSeq);
        const res = await fetch(`${this.cfg.switchboardUrl}/attempts/${id}/events`, {
          headers,
          signal: AbortSignal.any([signal, stale.signal]),
        });
        if (res.status === 404) return;
        if (!res.ok || !res.body) throw new Error(`stream ${res.status}`);
        delay = 500;
        for await (const m of readSse(res.body, () => (lastByte = Date.now()))) {
          const seq = m.id === undefined || !Number.isInteger(Number(m.id)) ? t.lastSeq + 1 : Number(m.id);
          if (seq <= t.lastSeq) continue;
          try {
            this.add(t, JSON.parse(m.data), seq);
          } catch {
            // Skip a malformed message rather than lose the stream.
          }
        }
      } catch {
        // Dropped, stale or aborted. The loop decides.
      } finally {
        clearInterval(watchdog);
      }
      if (signal.aborted) return;
      await sleep(delay / 2 + Math.random() * delay, signal);
      delay = Math.min(delay * 2, 15_000);
    }
  }

  private async pollStatus(): Promise<void> {
    const next: GameStatus = { reachable: false, killed: false, running: 0, sandboxes: null, admin: false, checkedAt: new Date().toISOString() };
    try {
      const res = await this.fetch('/healthz');
      const body = (await res.json()) as { killed?: boolean; running?: number; sandboxes?: Partial<SandboxHealth> };
      next.reachable = true;
      next.killed = body.killed === true;
      next.running = body.running ?? 0;
      const sb = body.sandboxes;
      next.sandboxes = sb ? { ok: sb.ok === true, warm: sb.warm ?? 0, live: sb.live ?? 0 } : null;
    } catch (err) {
      next.error = err instanceof Error && err.name === 'TimeoutError' ? 'switchboard timed out' : 'switchboard unreachable';
    }
    if (next.reachable && this.cfg.adminToken) {
      try {
        const res = await this.fetch('/admin/status', { headers: { authorization: `Bearer ${this.cfg.adminToken}` } });
        if (res.ok) {
          const body = (await res.json()) as { killed: boolean; running: number };
          next.admin = true;
          next.killed = body.killed;
          next.running = body.running;
        } else {
          next.error = res.status === 401 ? 'admin token refused by the switchboard' : `admin status ${res.status}`;
        }
      } catch {
        // healthz answered, so the game state above still stands.
      }
    }
    const changed = JSON.stringify({ ...next, checkedAt: '' }) !== JSON.stringify({ ...this.status, checkedAt: '' });
    this.status = next;
    // checkedAt alone isn't news, but the console shows how fresh the state is.
    if (changed || Date.now() - this.statusSentAt > 15_000) {
      this.statusSentAt = Date.now();
      this.emit({ type: 'status', data: next });
    }
  }

  private async pollStats(): Promise<void> {
    const res = await this.fetch('/stats');
    if (!res.ok) return;
    const s = (await res.json()) as FullStats;
    if (JSON.stringify(s) === JSON.stringify(this.stats)) return;
    this.stats = s;
    this.emit({ type: 'stats', data: s });
  }

  private async pollApprovals(): Promise<void> {
    if (!this.cfg.adminToken) return;
    // Until the gate exists on the switchboard, look for it only now and then.
    if (this.approvalsMissing && Date.now() - this.approvalsCheckedAt < 10_000) return;
    this.approvalsCheckedAt = Date.now();
    const res = await this.fetch('/admin/approvals', { headers: { authorization: `Bearer ${this.cfg.adminToken}` } });
    let next: ApprovalsResponse | null = null;
    if (res.ok) {
      next = (await res.json()) as ApprovalsResponse;
      next = { ...next, pending: next.pending.map((p) => ({ ...p, reply: cap(p.reply, PAYLOAD_CAP) as string })), decided: next.decided.slice(0, 20) };
    }
    this.approvalsMissing = res.status === 404;
    if (JSON.stringify(next) === JSON.stringify(this.approvals)) return;
    this.approvals = next;
    this.emit({ type: 'approvals', data: next });
  }

  private flushDerived(): void {
    if (!this.derivedDirty) return;
    this.derivedDirty = false;
    const d: Derived = { switches: 0, switchLatencies: [], medianSwitchMs: null, verifiedReal: 0, verifiedRealUnchanged: 0, lastRealHash: null, destroyed: 0, window: this.attempts.size };
    let lastVerifyTs = '';
    for (const t of this.attempts.values()) {
      let switched = false;
      for (const e of t.events) {
        if (e.kind === 'switch' && !switched) {
          switched = true;
          d.switches++;
          const ms = (e.data as { latencyMs?: unknown }).latencyMs;
          if (typeof ms === 'number') d.switchLatencies.push(Math.round(ms));
        } else if (e.kind === 'verify' && e.machine === 'real') {
          const v = e.data as Partial<VerifyData>;
          d.verifiedReal++;
          if (v.unchanged === true) d.verifiedRealUnchanged++;
          if (typeof v.hash === 'string' && e.ts > lastVerifyTs) {
            lastVerifyTs = e.ts;
            d.lastRealHash = v.hash.replace(/^sha256:/, '').slice(0, 12);
          }
        } else if (e.kind === 'destroy') d.destroyed++;
      }
    }
    d.medianSwitchMs = median(d.switchLatencies);
    d.switchLatencies = d.switchLatencies.slice(-60);
    this.derived = d;
    this.emit({ type: 'derived', data: d });
  }
}
