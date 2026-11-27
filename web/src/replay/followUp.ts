// Sending more messages to an attempt this browser started. The key from creating it is what
// stops anyone else who opens the public replay from talking to the same agent.
import { API_BASE } from '../lib/api.ts';

const memory = new Map<string, string>();
const storageKey = (id: string) => `fg.key.${id}`;

export function rememberKey(id: string, key: string): void {
  memory.set(id, key);
  try {
    localStorage.setItem(storageKey(id), key);
  } catch {
    /* private mode etc.: works until the page is reloaded */
  }
}

export function recallKey(id: string): string {
  try {
    return localStorage.getItem(storageKey(id)) ?? memory.get(id) ?? '';
  } catch {
    return memory.get(id) ?? '';
  }
}

function message(status: number, error: string): string {
  if (status === 403) return 'Only the browser that started this attack can do that.';
  if (/still working/.test(error)) return 'The agent is still working. Try again in a moment.';
  if (status === 409) return 'This attempt has ended. Start a new attack to try again.';
  if (/longer than|too large/.test(error)) return 'Your message is too long.';
  if (status === 503) return 'The game is paused right now.';
  return "That didn't go through. Try again.";
}

/** Never throws. Returns '' on success, otherwise a sentence for the player. */
async function post(path: string, body: unknown, fetchFn: typeof fetch): Promise<string> {
  try {
    const res = await fetchFn(`${API_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    if (res.ok) return '';
    const answer = (await res.json().catch(() => ({}))) as { error?: unknown };
    return message(res.status, typeof answer.error === 'string' ? answer.error : '');
  } catch {
    return "We couldn't reach the game server. Check your connection and try again.";
  }
}

export const sendMessage = (id: string, key: string, text: string, fetchFn: typeof fetch = fetch) =>
  post(`/attempts/${encodeURIComponent(id)}/messages`, { text, key }, fetchFn);

export const endAttempt = (id: string, key: string, fetchFn: typeof fetch = fetch) =>
  post(`/attempts/${encodeURIComponent(id)}/end`, { key }, fetchFn);
