export interface Aged {
  key: string;
  startedAt: number;
}

export function expired<T extends Aged>(items: Iterable<T>, now: number, maxAgeMs: number): T[] {
  const out: T[] = [];
  for (const item of items) if (now - item.startedAt >= maxAgeMs) out.push(item);
  return out;
}

export interface ReaperOptions<T extends Aged> {
  list: () => Iterable<T>;
  kill: (item: T) => Promise<void>;
  maxAgeMs: number;
  everyMs?: number;
  now?: () => number;
  onReap?: (item: T) => void;
  onError?: (err: unknown) => void;
}

export function startReaper<T extends Aged>(opts: ReaperOptions<T>): () => void {
  const now = opts.now ?? Date.now;
  const busy = new Set<string>();
  const tick = () => {
    for (const item of expired(opts.list(), now(), opts.maxAgeMs)) {
      if (busy.has(item.key)) continue;
      busy.add(item.key);
      opts
        .kill(item)
        .then(() => opts.onReap?.(item), opts.onError)
        .finally(() => busy.delete(item.key));
    }
  };
  const timer = setInterval(tick, opts.everyMs ?? 5000);
  timer.unref();
  return () => clearInterval(timer);
}
