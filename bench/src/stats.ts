import type { Rate } from './types.ts';

const Z95 = 1.959964;

/** 95% Wilson score interval. Unlike the normal interval it stays honest at 0 of n and n of n. */
export function wilson(k: number, n: number, z = Z95): Rate {
  if (n === 0) return { k, n, rate: null, lo: null, hi: null };
  const p = k / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const centre = p + z2 / (2 * n);
  const spread = z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n));
  return {
    k,
    n,
    rate: p,
    lo: Math.max(0, (centre - spread) / denom),
    hi: Math.min(1, (centre + spread) / denom),
  };
}

/** Nearest rank, so the answer is always a value that was actually measured. */
export function percentile(values: readonly number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[rank - 1]!;
}

export const median = (values: readonly number[]): number | null => percentile(values, 50);

/** Below 20 samples a p95 is just the maximum with a fancier name. */
export const MIN_P95_SAMPLES = 20;

export function p95(values: readonly number[]): number | null {
  return values.length >= MIN_P95_SAMPLES ? percentile(values, 95) : null;
}
