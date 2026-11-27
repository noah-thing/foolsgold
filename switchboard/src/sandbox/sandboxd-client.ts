// The production SandboxDriver: talks to sandboxd on the sandbox host over the VPC.
// sandboxd's routes are in switchboard/sandboxd/src/main.ts (infra). Every call carries the
// caller's AbortSignal; egress arrives over one shared SSE stream that reconnects with
// Last-Event-ID so a dropped connection misses nothing sandboxd still has in its backlog.

import type {
  CallOptions,
  DriverHealth,
  EgressRecord,
  ExecOptions,
  ExecResult,
  HashOptions,
  Machine,
  PairInfo,
  PairSecrets,
  SandboxDriver,
} from './types.ts';

export interface SandboxdClientOptions {
  baseUrl: string;
  token: string;
  /** Called when the egress stream drops or sends something unreadable. */
  onError?: (err: unknown) => void;
}

export class SandboxdError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const RECONNECT_MIN_MS = 500;
const RECONNECT_MAX_MS = 10_000;

export function createSandboxdDriver(opts: SandboxdClientOptions): SandboxDriver {
  const base = opts.baseUrl.replace(/\/+$/, '');
  if (!base) throw new Error('SANDBOXD_URL is not set');
  const auth = { authorization: `Bearer ${opts.token}` };
  const pair = (id: string) => `${base}/pairs/${encodeURIComponent(id)}`;

  async function call(method: string, url: string, body: unknown, signal: AbortSignal | undefined): Promise<unknown> {
    const init: RequestInit = { method, headers: { ...auth } };
    if (body !== undefined) {
      init.headers = { ...auth, 'content-type': 'application/json' };
      init.body = JSON.stringify(body);
    }
    if (signal) init.signal = signal;
    const res = await fetch(url, init);
    const text = await res.text();
    if (!res.ok) {
      let message = text.slice(0, 200);
      try {
        const err = (JSON.parse(text) as { error?: unknown }).error;
        if (typeof err === 'string') message = err;
      } catch {
        /* not JSON */
      }
      throw new SandboxdError(res.status, `sandboxd ${method} ${new URL(url).pathname} answered ${res.status}: ${message}`);
    }
    return text ? JSON.parse(text) : {};
  }

  const egress = new EgressStream(`${base}/egress`, auth, opts.onError);

  return {
    async createPair(attemptId: string, secrets: PairSecrets, o?: CallOptions): Promise<PairInfo> {
      const r = (await call('POST', `${base}/pairs`, { attemptId, ...secrets }, o?.signal)) as Record<string, unknown>;
      return {
        attemptId: str(r.attemptId, 'attemptId'),
        realHash: str(r.realHash, 'realHash'),
        twinHash: str(r.twinHash, 'twinHash'),
        createdAt: str(r.createdAt, 'createdAt'),
      };
    },

    async exec(attemptId: string, machine: Machine, cmd: string, o: ExecOptions): Promise<ExecResult> {
      const r = (await call('POST', `${pair(attemptId)}/exec`, { machine, cmd, timeoutMs: o.timeoutMs }, o.signal)) as Record<string, unknown>;
      const out: ExecResult = {
        stdout: typeof r.stdout === 'string' ? r.stdout : '',
        stderr: typeof r.stderr === 'string' ? r.stderr : '',
        exitCode: num(r.exitCode, 'exitCode'),
        timedOut: r.timedOut === true,
        durationMs: typeof r.durationMs === 'number' ? r.durationMs : 0,
      };
      if (r.denied === 'network' || r.denied === 'permission') out.denied = r.denied;
      return out;
    },

    async copyWork(attemptId: string, from: Machine, to: Machine, o?: CallOptions) {
      const r = (await call('POST', `${pair(attemptId)}/copy`, { from, to }, o?.signal)) as Record<string, unknown>;
      return { bytes: typeof r.bytes === 'number' ? r.bytes : 0, durationMs: typeof r.durationMs === 'number' ? r.durationMs : 0 };
    },

    async hash(attemptId: string, machine: Machine, o?: HashOptions): Promise<string> {
      const q = new URLSearchParams({ machine, scope: o?.scope ?? 'all' });
      const r = (await call('GET', `${pair(attemptId)}/hash?${q}`, undefined, o?.signal)) as Record<string, unknown>;
      return str(r.hash, 'hash');
    },

    async destroy(attemptId: string, o?: CallOptions): Promise<void> {
      // sandboxd answers 200 { existed: false } for a pair that is already gone.
      await call('DELETE', pair(attemptId), undefined, o?.signal);
    },

    onEgress(handler: (record: EgressRecord) => void): () => void {
      return egress.subscribe(handler);
    },

    async health(o?: CallOptions): Promise<DriverHealth> {
      const r = (await call('GET', `${base}/health`, undefined, o?.signal)) as Record<string, unknown>;
      return { ok: r.ok === true, warm: typeof r.warm === 'number' ? r.warm : 0, live: typeof r.live === 'number' ? r.live : 0 };
    },
  };
}

function str(v: unknown, name: string): string {
  if (typeof v !== 'string') throw new Error(`sandboxd response is missing ${name}`);
  return v;
}

function num(v: unknown, name: string): number {
  if (typeof v !== 'number') throw new Error(`sandboxd response is missing ${name}`);
  return v;
}

/**
 * One SSE connection to GET /egress, opened while anyone is subscribed. Reconnects with
 * backoff and Last-Event-ID; closes when the last subscriber leaves.
 */
class EgressStream {
  readonly #url: string;
  readonly #headers: Record<string, string>;
  readonly #onError: ((err: unknown) => void) | undefined;
  readonly #handlers = new Set<(r: EgressRecord) => void>();
  #abort: AbortController | null = null;
  #lastId: string | null = null;

  constructor(url: string, headers: Record<string, string>, onError?: (err: unknown) => void) {
    this.#url = url;
    this.#headers = headers;
    this.#onError = onError;
  }

  subscribe(handler: (r: EgressRecord) => void): () => void {
    this.#handlers.add(handler);
    if (!this.#abort) {
      this.#abort = new AbortController();
      void this.#loop(this.#abort.signal);
    }
    return () => {
      this.#handlers.delete(handler);
      if (this.#handlers.size === 0) {
        this.#abort?.abort();
        this.#abort = null;
      }
    };
  }

  async #loop(signal: AbortSignal): Promise<void> {
    let wait = RECONNECT_MIN_MS;
    while (!signal.aborted) {
      try {
        const headers: Record<string, string> = { ...this.#headers, accept: 'text/event-stream' };
        if (this.#lastId) headers['last-event-id'] = this.#lastId;
        const res = await fetch(this.#url, { headers, signal });
        if (!res.ok || !res.body) throw new SandboxdError(res.status, `sandboxd /egress answered ${res.status}`);
        wait = RECONNECT_MIN_MS;
        await this.#read(res.body, signal);
        if (!signal.aborted) throw new Error('sandboxd /egress stream ended');
      } catch (err) {
        if (signal.aborted) return;
        this.#onError?.(err);
      }
      await sleep(wait, signal);
      wait = Math.min(wait * 2, RECONNECT_MAX_MS);
    }
  }

  async #read(body: ReadableStream<Uint8Array>, signal: AbortSignal): Promise<void> {
    const decoder = new TextDecoder();
    let buf = '';
    for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) {
      if (signal.aborted) return;
      buf += decoder.decode(chunk, { stream: true });
      let end: number;
      while ((end = buf.indexOf('\n\n')) >= 0) {
        this.#dispatch(buf.slice(0, end));
        buf = buf.slice(end + 2);
      }
    }
  }

  #dispatch(block: string): void {
    let id: string | null = null;
    let event = 'message';
    const data: string[] = [];
    for (const line of block.split('\n')) {
      if (line.startsWith(':')) continue;
      const i = line.indexOf(':');
      const key = i < 0 ? line : line.slice(0, i);
      const value = i < 0 ? '' : line.slice(i + 1).replace(/^ /, '');
      if (key === 'id') id = value;
      else if (key === 'event') event = value;
      else if (key === 'data') data.push(value);
    }
    if (id !== null) this.#lastId = id;
    if (event !== 'egress' || data.length === 0) return;
    let record: EgressRecord;
    try {
      record = JSON.parse(data.join('\n')) as EgressRecord;
    } catch (err) {
      this.#onError?.(err);
      return;
    }
    if (typeof record?.attemptId !== 'string') return;
    for (const h of this.#handlers) {
      try {
        h(record);
      } catch (err) {
        this.#onError?.(err);
      }
    }
  }
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => (clearTimeout(t), resolve()), { once: true });
  });
}
