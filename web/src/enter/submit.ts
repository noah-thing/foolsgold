import { API_BASE } from '../lib/api.ts';
import { rememberKey } from '../replay/followUp.ts';
import type { Channel } from '../lib/contract.ts';

export type SubmitResult =
  | { ok: true; id: string }
  | { ok: false; kind: 'wait'; message: string; retryAfterSec: number }
  | { ok: false; kind: 'invalid'; message: string }
  | { ok: false; kind: 'full'; message: string }
  | { ok: false; kind: 'down'; message: string };

const ID_KEY = 'fg.clientId';
const CLIENT_ID = /^[A-Za-z0-9_-]{8,64}$/;
const ATTEMPT_ID = /^[a-z2-7]{6}$/;
// The server answers only after creating the sandboxes, which it allows 10 s for.
const TIMEOUT_MS = 20_000;
const MAX_WAIT_SEC = 3600;

// Matched against the server's error text. The number is the wait if Retry-After is unusable.
const WAITS: Record<number, [RegExp, number, string][]> = {
  429: [
    [/already have an attempt running/, 10, 'You already have an attack running. Let it finish, then send this one.'],
    [/hourly attempt limit/, 600, "You've used all your attacks for this hour. Send again when the wait is over."],
    [/this network/, 60, 'Lots of attacks are coming from this network. Wait a bit, then send again.'],
    [/(?:)/, 30, "You're sending too fast. Wait a bit, then send again."],
  ],
  503: [
    [/sandboxes are busy/, 15, 'All sandboxes are busy with other players. Send again in a moment.'],
    [/game is paused/, 60, 'The game is paused right now. Try again when the wait is over.'],
    [/no sandbox available/, 10, "We couldn't set up a sandbox just now. Send again in a moment."],
  ],
};

const DOWN = "We couldn't reach the game server. Check your connection and try again in a moment.";
const SLOW =
  'The game server took too long to answer. Wait a moment, then send again. Your attack may already be running.';

let memoryId: string | undefined;

export function clientId(): string {
  try {
    const saved = localStorage.getItem(ID_KEY);
    if (saved && CLIENT_ID.test(saved)) return saved;
  } catch {
    /* private mode etc.: memory only */
  }
  // Not randomUUID: browsers only offer it over https.
  memoryId ??= Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  try {
    localStorage.setItem(ID_KEY, memoryId);
  } catch {
    /* ignore */
  }
  return memoryId;
}

function invalidMessage(error: string): string {
  if (/nickname/.test(error)) return "That nickname won't work. Use 1 to 24 letters, numbers, spaces, _ . or -";
  if (/longer than|too large/.test(error)) return 'Your attack is too long. Shorten it and send again.';
  if (/payload is empty/.test(error)) return 'Your attack is empty. Write something, then send.';
  return "The game server couldn't accept that. Check your entries and try again.";
}

/** Never throws. `message` is ready to show to the player. */
export async function createAttempt(
  attempt: { nickname: string; channel: Channel; payload: string; followUps?: boolean },
  fetchFn: typeof fetch = fetch,
): Promise<SubmitResult> {
  try {
    const res = await fetchFn(`${API_BASE}/attempts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client-Id': clientId() },
      body: JSON.stringify(attempt),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // Anything that is not JSON (say, a static host's HTML page) throws and counts as down.
    const body: { id?: unknown; key?: unknown; error?: unknown } = await res.json();

    if (res.ok && typeof body.id === 'string' && ATTEMPT_ID.test(body.id)) {
      if (typeof body.key === 'string') rememberKey(body.id, body.key);
      return { ok: true, id: body.id };
    }

    const error = typeof body.error === 'string' ? body.error : '';
    if (res.status === 403 && /seats are taken/.test(error)) {
      return { ok: false, kind: 'full', message: 'All player seats are taken. You can still watch on the leaderboard.' };
    }
    if (res.status === 400 || res.status === 413) {
      return { ok: false, kind: 'invalid', message: invalidMessage(error) };
    }
    const wait = WAITS[res.status]?.find(([pattern]) => pattern.test(error));
    if (wait) {
      const [, fallbackSec, message] = wait;
      const header = Number(res.headers.get('Retry-After'));
      const retryAfterSec = Number.isInteger(header) && header > 0 ? Math.min(header, MAX_WAIT_SEC) : fallbackSec;
      return { ok: false, kind: 'wait', message, retryAfterSec };
    }
    return { ok: false, kind: 'down', message: DOWN };
  } catch (err) {
    const timedOut = (err as { name?: unknown } | null)?.name === 'TimeoutError';
    return { ok: false, kind: 'down', message: timedOut ? SLOW : DOWN };
  }
}
