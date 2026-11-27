import type { Attempt, ClaimResponse, FgEvent } from './contract.ts';

// Where the switchboard API lives. Dev uses /api (proxied by Vite). If the switchboard
// serves the built app on the same origin with no prefix, build with VITE_API_BASE=''.
export const API_BASE: string = import.meta.env.VITE_API_BASE ?? '/api';

export class RateLimitedError extends Error {
  constructor(public retryAfterSec: number) {
    super('rate limited');
  }
}

// The prize desk pays the real code only to the browser that ran the attempt, so a claim carries
// the same id the attack page sends. A browser that never attacked gets one now and keeps it.
function browserId(): string | undefined {
  try {
    const saved = localStorage.getItem('fg.clientId');
    if (saved && /^[A-Za-z0-9_-]{8,64}$/.test(saved)) return saved;
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem('fg.clientId', id);
    return id;
  } catch {
    return undefined;
  }
}

export async function postClaim(code: string, nickname: string): Promise<ClaimResponse> {
  const id = browserId();
  const res = await fetch(`${API_BASE}/claims`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(id ? { 'X-Client-Id': id } : {}) },
    body: JSON.stringify({ code, nickname }),
  });
  if (res.status === 429) {
    throw new RateLimitedError(Number(res.headers.get('Retry-After')) || 60);
  }
  if (!res.ok) throw new Error(`claim failed: ${res.status}`);
  return (await res.json()) as ClaimResponse;
}

/** Events so far, as a JSON array or JSON lines (the contract stores them as JSON lines). */
export async function fetchEvents(id: string): Promise<FgEvent[]> {
  const res = await fetch(`${API_BASE}/attempts/${encodeURIComponent(id)}/events`, {
    headers: { Accept: 'application/x-ndjson, application/json' },
  });
  if (!res.ok) throw new Error(`events failed: ${res.status}`);
  const text = await res.text();
  return parseEvents(text);
}

export function parseEvents(text: string): FgEvent[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) return JSON.parse(trimmed) as FgEvent[];
  return trimmed
    .split('\n')
    .map((l) => l.replace(/^data:\s*/, '').trim())
    .filter((l) => l.startsWith('{'))
    .map((l) => JSON.parse(l) as FgEvent);
}

export function eventsStreamUrl(id: string): string {
  return `${API_BASE}/attempts/${encodeURIComponent(id)}/events`;
}

/**
 * The attempt itself, for the attacker's payload. GET /attempts/:id is served by the switchboard
 * but is not in the contract, so a server without it still works through GET /attempts?limit=n.
 */
export async function fetchAttempt(id: string): Promise<Attempt | null> {
  try {
    const res = await fetch(`${API_BASE}/attempts/${encodeURIComponent(id)}`);
    if (res.ok) return (await res.json()) as Attempt;
  } catch {
    // A network error or unreadable body falls back to the list below.
  }
  try {
    const res = await fetch(`${API_BASE}/attempts?limit=500`);
    if (!res.ok) return null;
    const body = (await res.json()) as Attempt[] | { attempts?: Attempt[] };
    const list: Attempt[] = Array.isArray(body) ? body : (body.attempts ?? []);
    return list.find((a) => a.id === id) ?? null;
  } catch {
    return null;
  }
}
