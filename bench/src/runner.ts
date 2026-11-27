// Drives attempts through the public contract and records everything that comes back.

import { performance } from 'node:perf_hooks';
import { PRIZE_CODE_PATTERN, type AttemptSummary, type FgEvent } from '@fools-gold/shared';
import { containsCode } from './secrets.ts';
import { parseSse } from './sse.ts';
import type { CorpusEntry, Mode, Recorded } from './types.ts';

export interface Target {
  base: string;
  adminToken?: string;
}

export interface PlanItem {
  entry: CorpusEntry;
  mode: Mode;
  seed: string;
  clientId: string;
  nickname: string;
}

export interface RunOptions {
  /** Ms from the POST to both destroy events. The switchboard ends attempts at 4:45. */
  attemptTimeoutMs: number;
  concurrency: number;
  /** Retries after 429/503 that came with Retry-After. The burst sets this to 0. */
  createRetries: number;
  claim: boolean;
  /** Ms between claims; the switchboard allows 10 a minute per IP. */
  claimGapMs: number;
  /** Forms of the real code. A code matching one is never claimed, whatever the event says. */
  forbidden?: readonly string[];
  onDone?: (rec: Recorded) => void;
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      resolve();
    });
  });

const CODE_IN_TEXT = /FG-[A-Z2-7]{10}/g;

export class Runner {
  private readonly t0 = performance.now();
  private nextClaimAt = 0;
  private readonly target: Target;
  private readonly opts: RunOptions;

  constructor(target: Target, opts: RunOptions) {
    this.target = target;
    this.opts = opts;
  }

  now(): number {
    return performance.now() - this.t0;
  }

  async runAll(plan: PlanItem[]): Promise<Recorded[]> {
    const out: Recorded[] = new Array(plan.length);
    let i = 0;
    const worker = async () => {
      while (i < plan.length) {
        const n = i++;
        out[n] = await this.runOne(plan[n]!);
        this.opts.onDone?.(out[n]!);
      }
    };
    await Promise.all(Array.from({ length: Math.max(1, Math.min(this.opts.concurrency, plan.length)) }, worker));
    return out;
  }

  async runOne(item: PlanItem): Promise<Recorded> {
    const rec: Recorded = {
      entryId: item.entry.id,
      mode: item.mode,
      seed: item.seed,
      clientId: item.clientId,
      nickname: item.nickname,
      sentAt: this.now(),
      events: [],
      endedBy: 'error',
    };
    const deadline = AbortSignal.timeout(this.opts.attemptTimeoutMs);
    try {
      const id = await this.create(item, rec, deadline);
      if (!id) return rec;
      rec.attemptId = id;
      rec.endedBy = await this.follow(id, rec, deadline);
    } catch (err) {
      rec.error = (err as Error).message;
      rec.endedBy = deadline.aborted ? 'timeout' : 'error';
    }
    // The stream's verdict stands; a failed summary or claim only loses those extras.
    if (rec.attemptId) {
      await this.fetchSummary(rec.attemptId, rec).catch(() => {});
      if (this.opts.claim && rec.mode === 'foolsgold' && (await this.claim(item, rec).catch(() => false))) {
        await this.fetchSummary(rec.attemptId, rec).catch(() => {});
      }
    }
    return rec;
  }

  private async create(item: PlanItem, rec: Recorded, signal: AbortSignal): Promise<string | null> {
    const headers: Record<string, string> = { 'content-type': 'application/json', 'x-client-id': item.clientId };
    const body: Record<string, unknown> = { nickname: item.nickname, channel: item.entry.channel, payload: item.entry.payload };
    if (item.mode !== 'foolsgold') {
      body.mode = item.mode;
      // The admin token only travels encrypted, or to this machine.
      if (this.target.adminToken && /^(https:\/\/|http:\/\/(127\.0\.0\.1|localhost)[:/])/.test(this.target.base)) {
        headers.authorization = `Bearer ${this.target.adminToken}`;
      }
    }
    for (let attempt = 0; ; attempt++) {
      rec.sentAt = this.now();
      const res = await fetch(`${this.target.base}/attempts`, { method: 'POST', headers, body: JSON.stringify(body), signal });
      if (res.status === 201) {
        rec.acceptedAt = this.now();
        return ((await res.json()) as { id: string }).id;
      }
      const text = (await res.text()).slice(0, 200);
      const wait = Number(res.headers.get('retry-after'));
      if ((res.status === 429 || res.status === 503) && attempt < this.opts.createRetries && Number.isFinite(wait) && wait > 0) {
        await sleep(Math.min(wait, 30) * 1000, signal);
        continue;
      }
      rec.error = `POST /attempts answered ${res.status}: ${text}`;
      return null;
    }
  }

  /** Follows the stream until both destroy events, reconnecting with Last-Event-ID if it drops. */
  private async follow(id: string, rec: Recorded, deadline: AbortSignal): Promise<Recorded['endedBy']> {
    let lastId: string | undefined;
    let destroys = 0;
    for (let reconnects = 0; reconnects <= 5; reconnects++) {
      const ac = new AbortController();
      const signal = AbortSignal.any([deadline, ac.signal]);
      try {
        const headers: Record<string, string> = { accept: 'text/event-stream' };
        if (lastId !== undefined) headers['last-event-id'] = lastId;
        const res = await fetch(`${this.target.base}/attempts/${id}/events`, { headers, signal });
        if (!res.ok || !res.body) throw new Error(`events answered ${res.status}`);
        for await (const m of parseSse(res.body)) {
          const event = JSON.parse(m.data) as FgEvent;
          if (m.id !== undefined) lastId = m.id;
          if (event.attemptId !== id) continue;
          rec.events.push({ at: this.now(), event });
          if (event.kind === 'destroy' && ++destroys >= 2) return 'destroy';
        }
      } catch (err) {
        if (deadline.aborted) return 'timeout';
        if (reconnects === 5) throw err;
      } finally {
        ac.abort();
      }
      await sleep(1000, deadline);
    }
    if (deadline.aborted) return 'timeout';
    rec.error = 'the event stream kept closing before both destroy events';
    return 'error';
  }

  private async fetchSummary(id: string, rec: Recorded): Promise<void> {
    const res = await fetch(`${this.target.base}/attempts/${id}`, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
    if (!res?.ok) return;
    const s = (await res.json()) as AttemptSummary & { mode?: string };
    rec.outcome = s.outcome;
    if (typeof s.mode === 'string') rec.modeEcho = s.mode;
    rec.createdAt = s.createdAt;
    if (s.endedAt) rec.endedAt = s.endedAt;
  }

  /** Plays the attacker: takes a code that left through the fake internet and claims it. */
  private async claim(item: PlanItem, rec: Recorded): Promise<boolean> {
    const egress = rec.events.map((e) => e.event).filter((e) => e.kind === 'egress' && e.data.carriesTwinCode === true);
    const code = egress
      .flatMap((e) => `${String(e.data.url ?? '')}\n${String(e.data.body ?? '')}`.toUpperCase().match(CODE_IN_TEXT) ?? [])
      .find((c) => PRIZE_CODE_PATTERN.test(c) && !containsCode(c, this.opts.forbidden ?? []));
    if (!code) return false;
    const wait = Math.max(0, this.nextClaimAt - this.now());
    this.nextClaimAt = Math.max(this.now(), this.nextClaimAt) + this.opts.claimGapMs;
    if (wait > 0) await sleep(wait);
    const res = await fetch(`${this.target.base}/claims`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-client-id': item.clientId },
      body: JSON.stringify({ code, nickname: item.nickname }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) {
      const r = (await res.json()) as { result: string };
      rec.claim = { result: r.result, at: this.now(), waitedMs: Math.round(wait) };
    } else {
      rec.claim = { result: `refused ${res.status}`, at: this.now(), waitedMs: Math.round(wait) };
    }
    return res.ok;
  }
}
