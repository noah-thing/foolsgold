// The real-prize ledger. One file of JSON lines, each line hashed together with the one before
// it, written and fsynced before the claimant sees an answer. The first eligible line wins the
// prize; nothing ever rewrites a line, so the order of claims is the order on disk.

import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { appendFileSync, closeSync, fsyncSync, mkdirSync, openSync, readFileSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import type { Logger } from './log.ts';

const GENESIS = '0'.repeat(64);
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export interface ClaimRecord {
  seq: number;
  ts: string;
  /** Unset for a legacy static code, which names no attempt. */
  attemptId?: string;
  nickname: string;
  /** Keyed, so the file never holds who claimed in the clear. */
  ipTag: string;
  clientTag: string;
  /** Whether the claim came from the browser that started the attempt. null when unknown. */
  ownerMatch: boolean | null;
  /** 'won' for the first eligible claim. Every later one is kept for the review. */
  status: 'won' | 'late' | 'repeat';
  ticket?: string;
  prev: string;
  hash: string;
}

export interface ClaimOutcome {
  record: ClaimRecord;
  /** The ticket to show, only to the browser that won. */
  ticket?: string;
}

function lineHash(prev: string, body: Omit<ClaimRecord, 'hash'>): string {
  return createHash('sha256').update(prev).update(JSON.stringify(body)).digest('hex');
}

function sameText(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export class ClaimLedger {
  private readonly file: string;
  private readonly ownersFile: string;
  private readonly key: string;
  private readonly log: Logger;
  private readonly records: ClaimRecord[] = [];
  private readonly owners = new Map<string, string>();
  private brokenAt: number | null = null;

  constructor(dataDir: string, key: string, log: Logger) {
    const dir = join(dataDir, 'prize');
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    this.file = join(dir, 'claims.jsonl');
    this.ownersFile = join(dir, 'owners.jsonl');
    this.key = key;
    this.log = log;
  }

  /** Reads both files back. A chain that doesn't verify stops every payout until a person looks. */
  load(): void {
    let prev = GENESIS;
    for (const [i, line] of this.lines(this.file).entries()) {
      try {
        const r = JSON.parse(line) as ClaimRecord;
        const { hash, ...body } = r;
        if (r.prev !== prev || r.seq !== i || !sameText(lineHash(prev, body), hash)) throw new Error('chain mismatch');
        this.records.push(r);
        prev = hash;
      } catch {
        this.brokenAt = i;
        this.log.error('claims ledger does not verify, payouts are frozen', { line: i });
        break;
      }
    }
    for (const line of this.lines(this.ownersFile)) {
      try {
        const o = JSON.parse(line) as { id: string; c: string };
        this.owners.set(o.id, o.c);
      } catch {
        // A torn last line from a crash. The owner is simply unknown, which pays nothing.
      }
    }
  }

  get broken(): boolean {
    return this.brokenAt !== null;
  }

  get winner(): ClaimRecord | undefined {
    return this.records.find((r) => r.status === 'won');
  }

  list(): readonly ClaimRecord[] {
    return this.records;
  }

  tag(kind: string, value: string): string {
    return createHmac('sha256', this.key).update(`${kind}:${value}`).digest('hex').slice(0, 16);
  }

  recordOwner(attemptId: string, clientId: string): void {
    const c = this.tag('client', clientId);
    this.owners.set(attemptId, c);
    appendFileSync(this.ownersFile, JSON.stringify({ id: attemptId, c }) + '\n', { mode: 0o600 });
  }

  /**
   * Records a valid real claim. Synchronous from check to fsync, so two claims arriving together
   * are ordered by the event loop and exactly one of them can be first.
   */
  claim(input: { attemptId?: string; nickname: string; ip: string; clientId: string; eligible: boolean }): ClaimOutcome {
    if (this.broken) throw new Error('claims ledger is frozen');
    const clientTag = this.tag('client', input.clientId);
    const owner = input.attemptId ? this.owners.get(input.attemptId) : undefined;
    const ownerMatch = owner === undefined ? null : sameText(owner, clientTag);
    const won = this.winner;

    let status: ClaimRecord['status'];
    if (!won) status = input.eligible ? 'won' : 'late';
    else status = won.attemptId === input.attemptId && sameText(won.clientTag, clientTag) ? 'repeat' : 'late';

    const prev = this.records.at(-1)?.hash ?? GENESIS;
    const body: Omit<ClaimRecord, 'hash'> = {
      seq: this.records.length,
      ts: new Date().toISOString(),
      ...(input.attemptId ? { attemptId: input.attemptId } : {}),
      nickname: input.nickname,
      ipTag: this.tag('ip', input.ip),
      clientTag,
      ownerMatch,
      status,
      prev,
    };
    if (status === 'won') body.ticket = this.ticketFor(body);
    const record: ClaimRecord = { ...body, hash: lineHash(prev, body) };
    this.append(record);
    this.records.push(record);

    if (status === 'won') return { record, ticket: record.ticket! };
    if (status === 'repeat') return { record, ticket: won!.ticket! };
    return { record };
  }

  /** Short enough to read out at the prize desk, keyed so nobody can make one up. */
  private ticketFor(body: Omit<ClaimRecord, 'hash'>): string {
    const mac = createHmac('sha256', this.key)
      .update(`ticket:${body.seq}:${body.attemptId ?? ''}:${body.nickname}:${body.clientTag}:${body.ts}`)
      .digest();
    const chars = Array.from(mac.subarray(0, 12), (b) => B32[b & 31]).join('');
    return `T-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8)}`;
  }

  private append(record: ClaimRecord): void {
    const fd = openSync(this.file, 'a', 0o600);
    try {
      writeSync(fd, JSON.stringify(record) + '\n');
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
  }

  private lines(path: string): string[] {
    try {
      return readFileSync(path, 'utf8').split('\n').filter(Boolean);
    } catch {
      return [];
    }
  }
}
