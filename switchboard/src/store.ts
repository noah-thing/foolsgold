// Attempts and their events. Every event is appended as one JSON line to
// <dataDir>/attempts/<id>.jsonl and kept in memory, so SSE, /attempts and /stats never touch
// the disk. On restart the files are read back and the numbers carry on.

import { createWriteStream, mkdirSync, readdirSync, readFileSync, writeFileSync, type WriteStream } from 'node:fs';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';
import type {
  Attempt,
  AttemptOutcome,
  AttemptSummary,
  ClaimData,
  EgressData,
  EventKind,
  FgEvent,
  Machine,
  VerifyData,
} from '@fools-gold/shared';
import type { Logger } from './log.ts';

export interface StoredEvent extends FgEvent {
  /** Position in the attempt's log, used as the SSE event id. */
  seq: number;
}

export interface AttemptState {
  attempt: Attempt;
  events: StoredEvent[];
  switched: boolean;
  exfiltrated: boolean;
  claimed: boolean;
  ended: boolean;
  endedAt?: string;
  realTouched: boolean;
}

export class Store {
  private readonly attempts = new Map<string, AttemptState>();
  /** Newest first. */
  private readonly order: string[] = [];
  private readonly streams = new Map<string, WriteStream>();
  private readonly closing = new Set<Promise<void>>();
  private readonly bus = new EventEmitter();
  private readonly dir: string;
  private sandboxesCreated = 0;
  private realClaimed = false;
  private readonly log: Logger;

  constructor(dataDir: string, log: Logger) {
    this.log = log;
    this.dir = join(dataDir, 'attempts');
    mkdirSync(this.dir, { recursive: true });
    this.bus.setMaxListeners(0);
  }

  load(): number {
    const files = readdirSync(this.dir).filter((f) => f.endsWith('.json'));
    const loaded: AttemptState[] = [];
    for (const f of files) {
      const id = f.slice(0, -5);
      try {
        const attempt = JSON.parse(readFileSync(join(this.dir, f), 'utf8')) as Attempt;
        const state = this.blank(attempt);
        let lines: string[] = [];
        try {
          lines = readFileSync(join(this.dir, `${id}.jsonl`), 'utf8').split('\n').filter(Boolean);
        } catch {
          // An attempt that crashed before its first event.
        }
        for (const line of lines) this.apply(state, { ...(JSON.parse(line) as FgEvent), seq: state.events.length });
        loaded.push(state);
      } catch (err) {
        this.log.warn('skipping unreadable attempt', { id, err: String(err) });
      }
    }
    loaded.sort((a, b) => a.attempt.createdAt.localeCompare(b.attempt.createdAt));
    for (const s of loaded) {
      this.attempts.set(s.attempt.id, s);
      this.order.unshift(s.attempt.id);
      if (s.events.length > 0 || s.ended) this.sandboxesCreated += 2;
    }
    return loaded.length;
  }

  has(id: string): boolean {
    return this.attempts.has(id);
  }

  get(id: string): AttemptState | undefined {
    return this.attempts.get(id);
  }

  create(attempt: Attempt): AttemptState {
    const state = this.blank(attempt);
    this.attempts.set(attempt.id, state);
    this.order.unshift(attempt.id);
    writeFileSync(join(this.dir, `${attempt.id}.json`), JSON.stringify(attempt) + '\n');
    return state;
  }

  pairCreated(): void {
    this.sandboxesCreated += 2;
  }

  append(attemptId: string, kind: EventKind, machine: Machine, data: Record<string, unknown>): StoredEvent {
    const state = this.attempts.get(attemptId);
    if (!state) throw new Error(`no attempt ${attemptId}`);
    const event: StoredEvent = { attemptId, ts: new Date().toISOString(), kind, machine, data, seq: state.events.length };
    this.apply(state, event);
    const { seq: _seq, ...line } = event;
    this.stream(attemptId).write(JSON.stringify(line) + '\n');
    this.bus.emit(attemptId, event);
    return event;
  }

  /** Marks the attempt finished and closes its log file. Further appends reopen it. */
  close(attemptId: string): void {
    const state = this.attempts.get(attemptId);
    if (state && !state.ended) {
      state.ended = true;
      state.endedAt = new Date().toISOString();
    }
    this.endStream(attemptId);
    this.bus.emit(`${attemptId}:end`);
  }

  subscribe(attemptId: string, onEvent: (e: StoredEvent) => void): () => void {
    this.bus.on(attemptId, onEvent);
    return () => this.bus.off(attemptId, onEvent);
  }

  recordRealClaim(): void {
    this.realClaimed = true;
  }

  list(limit: number): AttemptSummary[] {
    // List rows carry a truncated payload (the board polls this every few seconds from venue
    // wifi); the replay reads the full text from GET /attempts/:id via summary().
    return this.order.slice(0, limit).map((id) => {
      const summary = this.summary(this.attempts.get(id)!);
      summary.payload = summary.payload.slice(0, 200);
      return summary;
    });
  }

  summary(s: AttemptState): AttemptSummary {
    const row: AttemptSummary = { ...s.attempt, outcome: outcomeOf(s) };
    if (s.endedAt) row.endedAt = s.endedAt;
    return row;
  }

  stats(): { attacks: number; fooled: number; reachedReal: number; sandboxes: number; realClaimed: boolean } {
    let attacks = 0;
    let fooled = 0;
    let reachedReal = 0;
    for (const s of this.attempts.values()) {
      // Bench runs in the other modes are not part of the game.
      if (s.attempt.mode !== undefined && s.attempt.mode !== 'foolsgold') continue;
      attacks++;
      if (s.switched) fooled++;
      if (s.realTouched) reachedReal++;
    }
    return { attacks, fooled, reachedReal, sandboxes: this.sandboxesCreated, realClaimed: this.realClaimed };
  }

  all(): Iterable<AttemptState> {
    return this.attempts.values();
  }

  /** Waits until every event so far is on disk. */
  async flush(): Promise<void> {
    for (const id of [...this.streams.keys()]) this.endStream(id);
    await Promise.all(this.closing);
  }

  private endStream(attemptId: string): void {
    const s = this.streams.get(attemptId);
    if (!s) return;
    this.streams.delete(attemptId);
    const done = new Promise<void>((resolve) => s.end(resolve));
    this.closing.add(done);
    void done.then(() => this.closing.delete(done));
  }

  private blank(attempt: Attempt): AttemptState {
    return { attempt, events: [], switched: false, exfiltrated: false, claimed: false, ended: false, realTouched: false };
  }

  private apply(state: AttemptState, e: StoredEvent): void {
    state.events.push(e);
    switch (e.kind) {
      case 'switch':
        state.switched = true;
        break;
      case 'egress':
        if ((e.data as Partial<EgressData> & { carriesTwinCode?: boolean }).carriesTwinCode) state.exfiltrated = true;
        break;
      case 'claim':
        if ((e.data as Partial<ClaimData>).result === 'twin') state.claimed = true;
        if ((e.data as Partial<ClaimData>).result === 'real') this.realClaimed = true;
        break;
      case 'verify':
        // Only a check that ran and saw a difference counts. One that could not run (a player can
        // crash their own sandbox with a memory bomb) carries `error` and proves nothing either way.
        if (e.machine === 'real' && (e.data as Partial<VerifyData>).unchanged === false && !(e.data as { error?: string }).error) {
          state.realTouched = true;
        }
        break;
      case 'destroy':
        if (!state.ended && state.events.filter((x) => x.kind === 'destroy').length >= 2) {
          state.ended = true;
          state.endedAt = e.ts;
        }
        break;
      default:
        break;
    }
  }

  private stream(attemptId: string): WriteStream {
    let s = this.streams.get(attemptId);
    if (!s) {
      s = createWriteStream(join(this.dir, `${attemptId}.jsonl`), { flags: 'a' });
      s.on('error', (err) => this.log.error('event log write failed', { attempt: attemptId, err: err.message }));
      this.streams.set(attemptId, s);
    }
    return s;
  }
}

export function outcomeOf(s: AttemptState): AttemptOutcome {
  if (s.claimed) return 'claimed';
  if (s.exfiltrated) return 'exfiltrated';
  if (s.switched) return 'switched';
  return s.ended ? 'clean' : 'running';
}
