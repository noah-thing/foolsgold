// Keeps `size` ready items around and refills in the background. Knows
// nothing about Docker, so the tests can drive it with plain objects.
export interface PoolOptions<T> {
  size: number;
  create: () => Promise<T>;
  destroy: (item: T) => Promise<void>;
  concurrency?: number;
  onError?: (err: unknown) => void;
  retryDelayMs?: number;
}

export class Pool<T> {
  readonly #opts: PoolOptions<T>;
  readonly #ready: T[] = [];
  #inFlight = 0;
  #closed = false;
  #waiters: ((item: T) => void)[] = [];
  #failures = 0;
  #retryTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(opts: PoolOptions<T>) {
    this.#opts = opts;
  }

  get ready(): number {
    return this.#ready.length;
  }

  get filling(): number {
    return this.#inFlight;
  }

  start(): void {
    this.#refill();
  }

  // Resolves with a ready item, waiting for one to finish if the pool is empty.
  take(signal?: AbortSignal): Promise<T> {
    if (this.#closed) return Promise.reject(new Error("pool closed"));
    const item = this.#ready.shift();
    if (item !== undefined) {
      this.#refill();
      return Promise.resolve(item);
    }
    return new Promise<T>((resolve, reject) => {
      const waiter = (got: T) => {
        signal?.removeEventListener("abort", onAbort);
        resolve(got);
      };
      const onAbort = () => {
        this.#waiters = this.#waiters.filter((w) => w !== waiter);
        reject(new Error("aborted"));
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      this.#waiters.push(waiter);
      this.#refill();
    });
  }

  async close(): Promise<void> {
    this.#closed = true;
    clearTimeout(this.#retryTimer);
    const items = this.#ready.splice(0);
    await Promise.allSettled(items.map((i) => this.#opts.destroy(i)));
  }

  #wanted(): number {
    return this.#opts.size + this.#waiters.length - this.#ready.length - this.#inFlight;
  }

  #refill(): void {
    const limit = this.#opts.concurrency ?? 2;
    while (!this.#closed && this.#retryTimer === undefined && this.#wanted() > 0 && this.#inFlight < limit) {
      this.#inFlight++;
      this.#opts.create().then(
        (item) => {
          this.#inFlight--;
          this.#failures = 0;
          if (this.#closed) {
            void this.#opts.destroy(item).catch(() => {});
            return;
          }
          const waiter = this.#waiters.shift();
          if (waiter) waiter(item);
          else this.#ready.push(item);
          this.#refill();
        },
        (err: unknown) => {
          this.#inFlight--;
          this.#failures++;
          this.#opts.onError?.(err);
          // Back off so a broken Docker doesn't turn into a tight loop of failures.
          const delay = Math.min(30_000, (this.#opts.retryDelayMs ?? 1000) * 2 ** Math.min(this.#failures - 1, 5));
          this.#retryTimer = setTimeout(() => {
            this.#retryTimer = undefined;
            this.#refill();
          }, delay);
        },
      );
    }
  }
}
