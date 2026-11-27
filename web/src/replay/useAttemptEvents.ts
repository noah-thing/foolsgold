import { useEffect, useRef, useState } from 'react';
import { eventsStreamUrl, fetchEvents } from '../lib/api.ts';
import type { FgEvent } from '../lib/contract.ts';
import { fixtures } from './fixtures/index.ts';
import { eventKey, isOver } from './story.ts';

export type Source = 'sse' | 'polling' | 'fixture' | 'connecting' | 'error';

const POLL_MS = 2000;
const SSE_GRACE_MS = 3000;

/**
 * Events for one attempt: SSE first (history then live), falling back to polling
 * GET /attempts/:id/events every 2 s if the stream fails or stays silent.
 * `?fixture` in the URL (or no switchboard in dev) uses the local fixtures instead.
 */
export function useAttemptEvents(id: string, useFixture: boolean) {
  const [events, setEvents] = useState<FgEvent[]>([]);
  const [source, setSource] = useState<Source>('connecting');
  const seen = useRef(new Set<string>());

  useEffect(() => {
    seen.current = new Set();
    setEvents([]);

    if (useFixture) {
      const f = fixtures[id];
      setEvents(f?.events ?? []);
      setSource(f ? 'fixture' : 'error');
      return;
    }

    let closed = false;
    let es: EventSource | null = null;
    let pollTimer: ReturnType<typeof setTimeout> | undefined;
    let gotSse = false;

    let all: FgEvent[] = [];
    const add = (list: FgEvent[]) => {
      const fresh = list.filter((e) => {
        const k = eventKey(e);
        if (seen.current.has(k)) return false;
        seen.current.add(k);
        return true;
      });
      if (fresh.length) {
        all = [...all, ...fresh];
        setEvents(all);
      }
      return isOver(all);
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
      pollTimer = setTimeout(poll, POLL_MS);
    };

    const startPolling = () => {
      if (closed || pollTimer) return;
      es?.close();
      es = null;
      poll();
    };

    if (typeof EventSource !== 'undefined') {
      es = new EventSource(eventsStreamUrl(id));
      es.onmessage = (m) => {
        gotSse = true;
        setSource('sse');
        try {
          if (add([JSON.parse(m.data)])) es?.close();
        } catch {
          /* ignore malformed line */
        }
      };
      es.onerror = () => {
        if (!gotSse) startPolling();
      };
      setTimeout(() => {
        if (!gotSse) startPolling();
      }, SSE_GRACE_MS);
    } else {
      startPolling();
    }

    return () => {
      closed = true;
      es?.close();
      clearTimeout(pollTimer);
    };
  }, [id, useFixture]);

  return { events, source };
}
