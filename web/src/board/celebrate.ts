import type { Outcome, Row } from './data.ts';

// A row that moves up (say, to claimed) counts as news too, so the outcome is part of the key.
export const rowKey = (row: Row) => `${row.id}:${row.outcome}`;

// A switch can happen without the agent being tricked (any outside page does it), so say only that.
const CHEERS: Partial<Record<Outcome, string>> = {
  claimed: 'just cashed in a fake code!',
  exfiltrated: 'just got a fake code out!',
  switched: 'just got the AI moved to the copy!',
};

export interface News {
  key: string;
  nickname: string;
  text: string;
}

/** The best new attack worth announcing among the top five, if any. */
export function newsFrom(ranked: Row[], fresh: Set<string>): News | null {
  for (const row of ranked.slice(0, 5)) {
    const text = CHEERS[row.outcome];
    if (text && fresh.has(rowKey(row))) return { key: rowKey(row), nickname: row.nickname, text };
  }
  return null;
}
