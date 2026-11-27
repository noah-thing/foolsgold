// Prize tripwires. Anything that should be impossible on the prize path lands here: a real code
// in the twin's traffic or in an event, a real claim nobody's records explain, a ledger that
// doesn't verify. Mission control reads the list; PAUSE_ON_INCIDENT stops the game on the first leak.

import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Logger } from './log.ts';

export type IncidentKind =
  | 'real-code-in-egress'
  | 'real-code-in-event'
  | 'real-code-in-reply'
  | 'real-claim-unknown-attempt'
  | 'real-claim-ineligible'
  | 'real-claim-late'
  | 'real-claim-not-owner'
  | 'claims-ledger-broken';

/**
 * The kinds that mean a real code got out, or the ledger can't be trusted. Only these pause the
 * game; the rest are for the prize desk and must not let one claimant stop the room.
 */
export const PAUSES: ReadonlySet<IncidentKind> = new Set(['real-code-in-egress', 'real-code-in-event', 'claims-ledger-broken']);

export interface Incident {
  ts: string;
  kind: IncidentKind;
  attemptId?: string;
  detail?: string;
}

const KEPT = 200;

export class Incidents {
  private readonly items: Incident[] = [];
  private readonly file: string;
  private readonly log: Logger;
  private readonly onRaise: ((i: Incident) => void) | undefined;
  private total = 0;

  constructor(dataDir: string, log: Logger, onRaise?: (i: Incident) => void) {
    const dir = join(dataDir, 'prize');
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    this.file = join(dir, 'incidents.jsonl');
    this.log = log;
    this.onRaise = onRaise;
  }

  /** `detail` must never hold a secret: callers pass a description, not the text that matched. */
  raise(kind: IncidentKind, attemptId?: string, detail?: string): Incident {
    const incident: Incident = { ts: new Date().toISOString(), kind };
    if (attemptId) incident.attemptId = attemptId;
    if (detail) incident.detail = detail;
    this.items.push(incident);
    if (this.items.length > KEPT) this.items.shift();
    this.total++;
    try {
      appendFileSync(this.file, JSON.stringify(incident) + '\n', { mode: 0o600 });
    } catch (err) {
      this.log.error('could not write incident', { err: String(err) });
    }
    this.log.error('PRIZE INCIDENT', { kind, attempt: attemptId, detail });
    this.onRaise?.(incident);
    return incident;
  }

  get count(): number {
    return this.total;
  }

  list(): readonly Incident[] {
    return this.items;
  }
}
