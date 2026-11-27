// The console's state lives outside React. Stream messages are queued and applied every
// 200 ms, so a busy room costs five renders a second, not one per event. Each attempt's view
// object is replaced only when that attempt changed, which keeps memoised rows still.

import { useSyncExternalStore } from 'react';
import type { AttemptSummary, FgEvent } from '@fools-gold/shared';
import type { ApprovalsResponse, FullStats } from './gate.ts';
import type { Derived, GameStatus, StreamMessage } from './wire.ts';
import { BASE } from './api.ts';
import { viewOf, type AttemptView } from './attempt.ts';

export type Conn = 'connecting' | 'live' | 'stale' | 'reconnecting' | 'signed-out';

export interface SwitchMoment {
  attemptId: string;
  at: number;
}

export interface State {
  conn: Conn;
  connError: string | null;
  lastMessageAt: number;
  /** Server clock minus ours, so countdowns from the server read right. */
  clockSkewMs: number;
  attempts: Record<string, AttemptView>;
  order: string[];
  stats: FullStats | null;
  status: GameStatus | null;
  approvals: ApprovalsResponse | null;
  derived: Derived | null;
  /** Switches seen live, newest last. Snapshot history doesn't count as a moment. */
  moments: SwitchMoment[];
}

const FLUSH_MS = 200;
const STALE_MS = 30_000;
const MAX_ATTEMPTS = 100;
const MAX_EVENTS = 300;

let state: State = {
  conn: 'connecting',
  connError: null,
  lastMessageAt: 0,
  clockSkewMs: 0,
  attempts: {},
  order: [],
  stats: null,
  status: null,
  approvals: null,
  derived: null,
  moments: [],
};

const listeners = new Set<() => void>();
let queue: StreamMessage[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function set(next: Partial<State>): void {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

export function getState(): State {
  return state;
}

export function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => select(state),
  );
}

function apply(batch: StreamMessage[]): void {
  const attempts = { ...state.attempts };
  const raw = new Map<string, { summary: AttemptSummary; events: FgEvent[] }>();
  const touch = (id: string) => {
    let r = raw.get(id);
    if (!r) {
      const cur = attempts[id];
      if (!cur) return null;
      r = { summary: cur.summary, events: cur.events };
      raw.set(id, r);
    }
    return r;
  };
  let order = state.order;
  const next: Partial<State> = {};
  const moments = [...state.moments];

  for (const m of batch) {
    switch (m.type) {
      case 'snapshot': {
        for (const k of Object.keys(attempts)) delete attempts[k];
        raw.clear();
        for (const a of m.data.attempts) {
          raw.set(a.summary.id, { summary: a.summary, events: a.events });
          attempts[a.summary.id] = viewOf(a.summary, a.events);
        }
        order = m.data.attempts.map((a) => a.summary.id);
        next.stats = m.data.stats;
        next.status = m.data.status;
        next.approvals = m.data.approvals;
        next.derived = m.data.derived;
        next.clockSkewMs = Date.parse(m.data.serverTime) - Date.now();
        break;
      }
      case 'attempt': {
        const r = touch(m.data.id);
        if (r) r.summary = m.data;
        else {
          raw.set(m.data.id, { summary: m.data, events: [] });
          attempts[m.data.id] = viewOf(m.data, []);
          order = [m.data.id, ...order.filter((x) => x !== m.data.id)].slice(0, MAX_ATTEMPTS);
        }
        break;
      }
      case 'event': {
        const r = touch(m.data.attemptId);
        if (!r) break;
        r.events = r.events.length >= MAX_EVENTS ? [...r.events.slice(-MAX_EVENTS + 1), m.data] : [...r.events, m.data];
        // History that arrives late (an older attempt loaded after the fact) is not a moment.
        const age = Date.now() + state.clockSkewMs - Date.parse(m.data.ts);
        if (m.data.kind === 'switch' && age < 10_000) moments.push({ attemptId: m.data.attemptId, at: Date.now() });
        break;
      }
      case 'stats':
        next.stats = m.data;
        break;
      case 'status':
        next.status = m.data;
        break;
      case 'approvals':
        next.approvals = m.data;
        break;
      case 'derived':
        next.derived = m.data;
        break;
    }
  }
  for (const [id, r] of raw) attempts[id] = viewOf(r.summary, r.events);
  for (const id of Object.keys(attempts)) if (!order.includes(id)) delete attempts[id];
  set({ ...next, attempts, order, moments: moments.slice(-20), lastMessageAt: Date.now() });
}

function enqueue(m: StreamMessage): void {
  queue.push(m);
  flushTimer ??= setTimeout(() => {
    flushTimer = null;
    const batch = queue;
    queue = [];
    apply(batch);
  }, FLUSH_MS);
}

/** Opens the stream and keeps it open. Returns a stop function. */
export function connect(): () => void {
  let stopped = false;
  let ctrl: AbortController | null = null;
  let attempt = 0;
  let lastBytes = Date.now();

  const watchdog = setInterval(() => {
    if (state.conn === 'live' && Date.now() - lastBytes > STALE_MS) {
      set({ conn: 'stale' });
      ctrl?.abort();
    }
  }, 2_000);

  const onOnline = () => ctrl?.abort();
  window.addEventListener('online', onOnline);

  const run = async () => {
    while (!stopped) {
      ctrl = new AbortController();
      try {
        const res = await fetch(`${BASE}/stream`, { credentials: 'same-origin', signal: ctrl.signal, headers: { accept: 'text/event-stream' } });
        if (res.status === 401) {
          set({ conn: 'signed-out', connError: null });
          return;
        }
        if (!res.ok || !res.body) throw new Error(`the ops server answered ${res.status}`);
        attempt = 0;
        lastBytes = Date.now();
        set({ conn: 'live', connError: null });
        await read(res.body, () => (lastBytes = Date.now()));
        throw new Error('the stream ended');
      } catch (err) {
        if (stopped) return;
        const msg = err instanceof Error && err.name !== 'AbortError' ? err.message : 'connection lost';
        set({ conn: 'reconnecting', connError: msg });
      }
      // Full jitter, capped at 15 s.
      const wait = Math.random() * Math.min(15_000, 500 * 2 ** attempt++);
      await new Promise((r) => setTimeout(r, wait));
    }
  };
  void run();

  return () => {
    stopped = true;
    clearInterval(watchdog);
    window.removeEventListener('online', onOnline);
    ctrl?.abort();
  };
}

async function read(body: ReadableStream<Uint8Array>, onBytes: () => void): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    onBytes();
    buf += decoder.decode(value, { stream: true });
    let cut: number;
    while ((cut = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, cut);
      buf = buf.slice(cut + 2);
      let type = 'message';
      const data: string[] = [];
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) type = line.slice(6).trim();
        else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
      }
      if (!data.length) continue;
      try {
        enqueue({ type, data: JSON.parse(data.join('\n')) } as StreamMessage);
      } catch {
        // One bad message shouldn't cost the stream.
      }
    }
  }
}

/** Ticks once a second for countdowns and "ago" labels, without touching the store. */
let now = Date.now();
const clockListeners = new Set<() => void>();
setInterval(() => {
  now = Date.now();
  clockListeners.forEach((l) => l());
}, 1_000);

export function useNow(): number {
  return useSyncExternalStore(
    (l) => {
      clockListeners.add(l);
      return () => clockListeners.delete(l);
    },
    () => now,
  );
}
