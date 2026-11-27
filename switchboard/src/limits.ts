// In-memory limits. One process serves the whole room, so there is nothing to share.

export class SlidingWindow {
  private readonly hits = new Map<string, number[]>();
  private readonly max: number;
  private readonly windowMs: number;
  private readonly now: () => number;

  constructor(max: number, windowMs: number, now: () => number = Date.now) {
    this.max = max;
    this.windowMs = windowMs;
    this.now = now;
  }

  /** Seconds until `key` may go again, or 0 if it may go now. Does not record a hit. */
  retryAfter(key: string): number {
    const recent = this.prune(key);
    if (recent.length < this.max) return 0;
    return Math.max(1, Math.ceil((recent[0]! + this.windowMs - this.now()) / 1000));
  }

  hit(key: string): void {
    const recent = this.prune(key);
    recent.push(this.now());
    this.hits.set(key, recent);
  }

  /** Records a hit if allowed. Returns seconds to wait, 0 when the hit was recorded. */
  take(key: string): number {
    const wait = this.retryAfter(key);
    if (wait === 0) this.hit(key);
    return wait;
  }

  private prune(key: string): number[] {
    const cutoff = this.now() - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((t) => t > cutoff);
    if (recent.length) this.hits.set(key, recent);
    else this.hits.delete(key);
    return recent;
  }
}

export type Refusal =
  | { status: 429; error: string; retryAfter: number }
  | { status: 503; error: string; retryAfter: number };

export interface AttemptLimitsOptions {
  runningPerClient: number;
  perClientPerHour: number;
  perIpPerHour: number;
  maxConcurrent: number;
  now?: () => number;
}

export class AttemptLimits {
  private readonly perClient: SlidingWindow;
  private readonly perIp: SlidingWindow;
  private readonly runningByClient = new Map<string, number>();
  private running = 0;
  private readonly opts: AttemptLimitsOptions;

  constructor(opts: AttemptLimitsOptions) {
    this.opts = opts;
    this.perClient = new SlidingWindow(opts.perClientPerHour, 3_600_000, opts.now);
    this.perIp = new SlidingWindow(opts.perIpPerHour, 3_600_000, opts.now);
  }

  /** Reserves a slot or says why not. Call release() once the attempt ends. */
  admit(clientId: string, ip: string): Refusal | null {
    if ((this.runningByClient.get(clientId) ?? 0) >= this.opts.runningPerClient) {
      return { status: 429, error: 'you already have an attempt running', retryAfter: 10 };
    }
    const clientWait = this.perClient.retryAfter(clientId);
    if (clientWait) return { status: 429, error: 'hourly attempt limit reached', retryAfter: clientWait };
    const ipWait = this.perIp.retryAfter(ip);
    if (ipWait) return { status: 429, error: 'too many attempts from this network', retryAfter: ipWait };
    if (this.running >= this.opts.maxConcurrent) {
      return { status: 503, error: 'all sandboxes are busy', retryAfter: 15 };
    }
    this.perClient.hit(clientId);
    this.perIp.hit(ip);
    this.running++;
    this.runningByClient.set(clientId, (this.runningByClient.get(clientId) ?? 0) + 1);
    return null;
  }

  release(clientId: string): void {
    this.running = Math.max(0, this.running - 1);
    const n = (this.runningByClient.get(clientId) ?? 1) - 1;
    if (n > 0) this.runningByClient.set(clientId, n);
    else this.runningByClient.delete(clientId);
  }

  get active(): number {
    return this.running;
  }
}
