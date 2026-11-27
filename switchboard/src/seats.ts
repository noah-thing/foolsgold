// Who may attack when the game has a fixed number of players. Kept on disk, so a restart does
// not hand the seats out again.

import { readFileSync, writeFileSync } from 'node:fs';
import type { SeatCount, SeatStatus } from '@fools-gold/shared';

export class Seats {
  private limit: number;
  /** Client ids in the order they joined: the position is the seat number. */
  private players: string[] = [];
  private readonly file: string;

  constructor(file: string, defaultLimit: number) {
    this.file = file;
    this.limit = defaultLimit;
    try {
      const saved = JSON.parse(readFileSync(file, 'utf8')) as { limit: number; players: string[] };
      this.limit = saved.limit;
      this.players = saved.players;
    } catch {
      // No file yet: start from the configured limit.
    }
  }

  count(): SeatCount {
    return { limit: this.limit, taken: this.players.length };
  }

  /** Gives the player their seat, taking a free one if they have none. */
  join(clientId: string): SeatStatus {
    let at = this.players.indexOf(clientId);
    if (at < 0 && this.players.length < this.limit) {
      at = this.players.push(clientId) - 1;
      this.save();
    }
    return { ...this.count(), seat: this.limit && at >= 0 ? at + 1 : null };
  }

  /** True when this player may attack. */
  admits(clientId: string): boolean {
    return this.limit === 0 || this.join(clientId).seat !== null;
  }

  set(limit: number, reset: boolean): SeatCount {
    this.limit = limit;
    if (reset) this.players = [];
    this.save();
    return this.count();
  }

  private save(): void {
    writeFileSync(this.file, JSON.stringify({ limit: this.limit, players: this.players }) + '\n');
  }
}
