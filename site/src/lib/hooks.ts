import { useEffect, useRef, useState } from 'react';
import type { AttemptSummary, FgEvent, Stats } from '@fools-gold/shared';
import { eventsUrl, fetchAttempts, fetchEvents, fetchStats } from './api.ts';
import { buildStory, eventKey, type Story } from './story.ts';

export type Load<T> = { data: T | null; error: boolean };

export function usePoll<T>(fn: () => Promise<T>, everyMs: number, deps: unknown[] = []): Load<T> {
  const [state, setState] = useState<Load<T>>({ data: null, error: false });
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const data = await fn();
        if (alive) setState({ data, error: false });
      } catch {
        if (alive) setState((s) => ({ data: s.data, error: true }));
      }
      if (alive && !document.hidden) timer = setTimeout(tick, everyMs);
    };
    const onVisible = () => {
      if (!document.hidden) {
        clearTimeout(timer);
        tick();
      }
    };
    tick();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, deps);
  return state;
}

export const useStats = (everyMs = 5000) => usePoll<Stats>(fetchStats, everyMs);
export const useAttempts = (limit = 50, everyMs = 5000) => usePoll<AttemptSummary[]>(() => fetchAttempts(limit), everyMs, [limit]);

export type Source = 'connecting' | 'live' | 'polling' | 'error';

/** SSE first, polling every 2 s if the stream fails or stays silent. Stops once the real sandbox is destroyed. */
export function useEvents(id: string | null | undefined): { events: FgEvent[]; story: Story; source: Source } {
  const [events, setEvents] = useState<FgEvent[]>([]);
  const [source, setSource] = useState<Source>('connecting');
  const seen = useRef(new Set<string>());

  useEffect(() => {
    seen.current = new Set();
    setEvents([]);
    setSource('connecting');
    if (!id) return;

    let closed = false;
    let es: EventSource | null = null;
    let poller: ReturnType<typeof setTimeout> | undefined;
    let heard = false;

    const add = (list: FgEvent[]) => {
      const fresh = list.filter((e) => {
        const k = eventKey(e);
        if (seen.current.has(k)) return false;
        seen.current.add(k);
        return true;
      });
      if (fresh.length) setEvents((prev) => [...prev, ...fresh]);
      return list.some((e) => e.kind === 'destroy' && e.machine === 'real');
    };

    const poll = async () => {
      if (closed) return;
      try {
        const done = add(await fetchEvents(id));
        setSource('polling');
        if (done) return;
      } catch {
        setSource((s) => (s === 'connecting' ? 'error' : s));
      }
      poller = setTimeout(poll, 2000);
    };
    const fallback = () => {
      if (closed || poller || heard) return;
      es?.close();
      poll();
    };

    if (typeof EventSource !== 'undefined') {
      es = new EventSource(eventsUrl(id));
      es.onmessage = (m) => {
        heard = true;
        setSource('live');
        try {
          // A claim can follow the destroy events, so linger briefly before closing.
          if (add([JSON.parse(m.data) as FgEvent])) setTimeout(() => es?.close(), 2000);
        } catch {
          /* skip a malformed line */
        }
      };
      es.onerror = () => {
        if (!heard) fallback();
      };
      setTimeout(fallback, 3000);
    } else {
      poll();
    }
    return () => {
      closed = true;
      es?.close();
      clearTimeout(poller);
    };
  }, [id]);

  return { events, story: buildStory(events), source };
}

/**
 * The newest attempt whose code has been cashed in. Public surfaces only tell the full story of
 * claimed attempts, so an attacker never learns about the switch before the prize desk tells them.
 */
export function useLatestClaimed(attempts: AttemptSummary[] | null): string | null {
  return attempts?.find((a) => a.outcome === 'claimed')?.id ?? null;
}

/** Stories of several finished attempts, fetched once per change of the id list. */
export function useStories(ids: string[]): { id: string; story: Story }[] {
  const key = ids.join(',');
  const [list, setList] = useState<{ id: string; story: Story }[]>([]);
  useEffect(() => {
    let alive = true;
    const load = key ? key.split(',') : [];
    Promise.all(load.map((id) => fetchEvents(id).then((ev) => ({ id, story: buildStory(ev) })).catch(() => null))).then((r) => {
      if (alive) setList(r.filter((x): x is { id: string; story: Story } => x !== null));
    });
    return () => {
      alive = false;
    };
  }, [key]);
  return list;
}

export function useReducedMotion(): boolean {
  const [reduce, setReduce] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduce(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduce;
}

export function useNow(everyMs = 1000): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}
