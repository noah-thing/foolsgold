// The player's seat, for rounds where only the first few people may attack.
import type { SeatStatus } from '@fools-gold/shared';
import { API_BASE } from '../lib/api.ts';
import { clientId } from './submit.ts';

/** Takes a seat if one is free. Null when the server can't say, which must not block anyone. */
export async function joinSeat(fetchFn: typeof fetch = fetch): Promise<SeatStatus | null> {
  try {
    const res = await fetchFn(`${API_BASE}/seats`, {
      method: 'POST',
      headers: { 'X-Client-Id': clientId() },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as SeatStatus;
    return typeof body.limit === 'number' ? body : null;
  } catch {
    return null;
  }
}

export function seatMessage(status: SeatStatus | null): string {
  if (!status || status.limit === 0) return '';
  return status.seat === null
    ? `All ${status.limit} seats are taken. You can still watch on the leaderboard.`
    : `You're in: player ${status.seat} of ${status.limit}.`;
}
