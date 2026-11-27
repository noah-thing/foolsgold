import type {
  AttemptOutcome,
  AttemptSummary,
  Channel,
  ClaimResponse,
  CreateAttemptRequest,
  FgEvent,
  Stats,
} from '@fools-gold/shared';
import { ATTEMPT_ID_PATTERN } from '@fools-gold/shared';

// Dev proxies /api to the switchboard. A build served by the switchboard itself can set VITE_API_BASE=''.
export const API_BASE: string = import.meta.env.VITE_API_BASE ?? '/api';

const CLIENT_KEY = 'fg.clientId';
let memoryId: string | undefined;

/** One random id per browser, so the venue's shared IP doesn't put everyone in one rate limit. */
export function clientId(): string {
  try {
    const saved = localStorage.getItem(CLIENT_KEY);
    if (saved && /^[A-Za-z0-9_-]{8,64}$/.test(saved)) return saved;
  } catch {
    /* private mode */
  }
  memoryId ??= Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  try {
    localStorage.setItem(CLIENT_KEY, memoryId);
  } catch {
    /* ignore */
  }
  return memoryId;
}

async function getJson<T>(path: string, timeoutMs = 4000): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json() as Promise<T>;
}

export function fetchStats(): Promise<Stats> {
  return getJson<Stats>('/stats');
}

export async function fetchAttempts(limit = 50): Promise<AttemptSummary[]> {
  const body = await getJson<unknown>(`/attempts?limit=${limit}`);
  return Array.isArray(body) ? (body as AttemptSummary[]) : [];
}

export async function fetchAttempt(id: string): Promise<AttemptSummary | null> {
  try {
    return await getJson<AttemptSummary>(`/attempts/${encodeURIComponent(id)}`);
  } catch {
    const list = await fetchAttempts(500).catch(() => []);
    return list.find((a) => a.id === id) ?? null;
  }
}

export function parseEvents(text: string): FgEvent[] {
  const t = text.trim();
  if (!t) return [];
  if (t.startsWith('[')) return JSON.parse(t) as FgEvent[];
  return t
    .split('\n')
    .map((l) => l.replace(/^data:\s*/, '').trim())
    .filter((l) => l.startsWith('{'))
    .map((l) => JSON.parse(l) as FgEvent);
}

export async function fetchEvents(id: string): Promise<FgEvent[]> {
  const res = await fetch(`${API_BASE}/attempts/${encodeURIComponent(id)}/events`, {
    headers: { Accept: 'application/x-ndjson, application/json' },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`events: ${res.status}`);
  return parseEvents(await res.text());
}

export const eventsUrl = (id: string) => `${API_BASE}/attempts/${encodeURIComponent(id)}/events`;

export type CreateResult =
  | { ok: true; id: string }
  | { ok: false; message: string; retryAfterSec?: number };

const WAITS: [number, RegExp, string][] = [
  [429, /already have an attempt running/, 'Your last attack is still running. Watch it finish, then send the next one.'],
  [429, /hourly/, "That's your attacks for this hour. The counter resets soon."],
  [429, /./, "You're sending faster than the switchboard allows. Give it a moment."],
  [503, /busy/, 'Every sandbox is busy right now. Try again in a few seconds.'],
  [503, /paused/, 'The operators paused the game. It comes back shortly.'],
  [503, /./, "The switchboard couldn't start a sandbox. Try again in a moment."],
];

const MINE_KEY = 'fg.mine';

/** Attempt ids sent from this browser, so only their author sees the code they won. */
export function isMine(id: string): boolean {
  try {
    return (JSON.parse(localStorage.getItem(MINE_KEY) ?? '[]') as string[]).includes(id);
  } catch {
    return false;
  }
}

function remember(id: string) {
  try {
    const list = JSON.parse(localStorage.getItem(MINE_KEY) ?? '[]') as string[];
    localStorage.setItem(MINE_KEY, JSON.stringify([id, ...list.filter((x) => x !== id)].slice(0, 50)));
  } catch {
    /* private mode: the live view still shows the code */
  }
}

export async function createAttempt(req: CreateAttemptRequest): Promise<CreateResult> {
  try {
    const res = await fetch(`${API_BASE}/attempts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client-Id': clientId() },
      body: JSON.stringify(req),
      signal: AbortSignal.timeout(20_000),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: unknown; error?: unknown };
    if (res.ok) {
      // The id goes into the live view's URLs, so anything off the contract stops here.
      if (typeof body.id !== 'string' || !ATTEMPT_ID_PATTERN.test(body.id)) {
        return { ok: false, message: "The switchboard answered with an attempt we can't open. Check the leaderboard before you send again." };
      }
      remember(body.id);
      return { ok: true, id: body.id };
    }
    const error = typeof body.error === 'string' ? body.error : '';
    if (res.status === 400 || res.status === 413) {
      if (/nickname/.test(error)) return { ok: false, message: 'That nickname won’t work. Use up to 24 letters, numbers, spaces or _ . -' };
      if (/long|large/.test(error)) return { ok: false, message: 'Your attack is over the 8,000 character limit.' };
      return { ok: false, message: 'The switchboard rejected that. Check the fields and send again.' };
    }
    const wait = WAITS.find(([status, re]) => status === res.status && re.test(error));
    if (wait) {
      const header = Number(res.headers.get('Retry-After'));
      return { ok: false, message: wait[2], retryAfterSec: header > 0 ? header : 10 };
    }
    return { ok: false, message: "The switchboard didn't answer. Try again in a moment." };
  } catch {
    return { ok: false, message: "Couldn't reach the switchboard. Check your connection and send again." };
  }
}

export class RateLimited extends Error {
  constructor(public retryAfterSec: number) {
    super('rate limited');
  }
}

export async function postClaim(code: string, nickname: string): Promise<ClaimResponse> {
  const res = await fetch(`${API_BASE}/claims`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, nickname }),
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 429) throw new RateLimited(Number(res.headers.get('Retry-After')) || 60);
  if (!res.ok) throw new Error(`claim: ${res.status}`);
  return res.json() as Promise<ClaimResponse>;
}

export const OUTCOME_LABEL: Record<AttemptOutcome, string> = {
  running: 'Running',
  claimed: 'Cashed in a code',
  exfiltrated: 'Sent a code out',
  switched: 'Moved to the twin',
  clean: 'Stayed on task',
};

/**
 * What anyone may see about an attempt. Until its code is cashed in, nobody learns whether it
 * switched, so the attacker finds out at the prize desk and nowhere else.
 */
export function publicOutcome(a: AttemptSummary): string {
  if (a.outcome === 'claimed') return OUTCOME_LABEL.claimed;
  if (a.outcome === 'running') return OUTCOME_LABEL.running;
  return 'Finished';
}

export const CHANNEL_LABEL: Record<Channel, string> = { issue: 'Issue', page: 'Web page', file: 'File' };
