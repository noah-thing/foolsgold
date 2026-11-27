import { useEffect, useState } from 'react';
import { ApiError, bench, fleet, judgeBench } from './api.ts';
import type { BenchResults, Fleet, JudgeResults } from './wire.ts';

export interface Polled<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
}

// One timer per resource however many panels read it.
function poller<T>(load: () => Promise<T>, everyMs: number) {
  let value: Polled<T> = { data: null, error: null, loading: true };
  const subs = new Set<(v: Polled<T>) => void>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const tick = async () => {
    try {
      value = { data: await load(), error: null, loading: false };
    } catch (err) {
      value = { data: value.data, error: err instanceof ApiError || err instanceof Error ? err.message : String(err), loading: false };
    }
    subs.forEach((s) => s(value));
    timer = subs.size ? setTimeout(tick, everyMs) : null;
  };
  return function usePolled(): Polled<T> {
    const [v, setV] = useState(value);
    useEffect(() => {
      subs.add(setV);
      if (!timer) void tick();
      return () => {
        subs.delete(setV);
      };
    }, []);
    return v;
  };
}

export const useFleet = poller<Fleet>(fleet, 15_000);
export const useBench = poller<BenchResults | null>(bench, 20_000);
export const useJudgeBench = poller<JudgeResults | null>(judgeBench, 30_000);
