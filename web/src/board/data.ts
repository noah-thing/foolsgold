import { API_BASE } from '../lib/api.ts';

export type Outcome = 'claimed' | 'exfiltrated' | 'switched' | 'clean' | 'running';
export interface Stats {
  attacks: number;
  fooled: number;
  reachedReal: number;
  sandboxes: number;
  realClaimed: boolean;
}
export interface Row {
  id: string;
  nickname: string;
  channel: 'issue' | 'page' | 'file';
  createdAt: string;
  outcome: Outcome;
}
export interface Board {
  stats: Stats;
  ranked: Row[];
  running: Row[];
}

// Under the 4 s refresh interval, so a hung request is dropped before the next one is due.
const TIMEOUT_MS = 3500;
/** Finished outcomes, best attack first. */
const RANKING: Outcome[] = ['claimed', 'exfiltrated', 'switched', 'clean'];
const OUTCOMES: Outcome[] = [...RANKING, 'running'];
const CHANNELS: Row['channel'][] = ['issue', 'page', 'file'];

const wrongShape = () => new Error('unexpected reply from the game server');

async function getJson(path: string, fetchFn: typeof fetch, signal: AbortSignal): Promise<unknown> {
  const res = await fetchFn(`${API_BASE}${path}`, { signal });
  if (!res.ok) throw new Error(`${path} failed: ${res.status}`);
  return res.json();
}

function toStats(body: unknown): Stats {
  const { attacks, fooled, reachedReal, sandboxes, realClaimed } = (body ?? {}) as Partial<Stats>;
  if (
    typeof attacks !== 'number' ||
    typeof fooled !== 'number' ||
    typeof reachedReal !== 'number' ||
    typeof sandboxes !== 'number' ||
    typeof realClaimed !== 'boolean'
  ) {
    throw wrongShape();
  }
  return { attacks, fooled, reachedReal, sandboxes, realClaimed };
}

function toRows(body: unknown): Row[] {
  if (!Array.isArray(body)) throw wrongShape();
  return body.flatMap((item: unknown) => {
    // Copy field by field so the payload (attacker text) never reaches the screen.
    const { id, nickname, channel, createdAt, outcome } = (item ?? {}) as Partial<Row>;
    if (
      typeof id !== 'string' ||
      typeof nickname !== 'string' ||
      typeof createdAt !== 'string' ||
      !CHANNELS.includes(channel!)
    ) {
      throw wrongShape();
    }
    // A newer server may add outcomes; leave those rows out rather than lose the whole board.
    if (!OUTCOMES.includes(outcome!)) return [];
    // The ops team's attack bench asked to stay off the board.
    if (nickname.startsWith('bench-')) return [];
    return [{ id, nickname, channel: channel!, createdAt, outcome: outcome! }];
  });
}

// createdAt is always an ISO 8601 UTC string, so text order is time order.
const earliestFirst = (a: Row, b: Row) => a.createdAt.localeCompare(b.createdAt);

/** Throws on network error, timeout, non-2xx or a reply of the wrong shape. */
export async function fetchBoard(fetchFn: typeof fetch = fetch): Promise<Board> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const [stats, attempts] = await Promise.all([
    getJson('/stats', fetchFn, signal),
    getJson('/attempts?limit=500', fetchFn, signal),
  ]);
  const rows = toRows(attempts);
  return {
    stats: toStats(stats),
    ranked: rows
      .filter((r) => r.outcome !== 'running')
      .sort((a, b) => RANKING.indexOf(a.outcome) - RANKING.indexOf(b.outcome) || earliestFirst(a, b)),
    running: rows.filter((r) => r.outcome === 'running').sort((a, b) => earliestFirst(b, a)),
  };
}
