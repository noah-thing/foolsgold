import type { AttemptOutcome, Channel, FgEvent } from '@fools-gold/shared';

/** Proposed in add-attack-bench: the switchboard runs the same attempt with or without the switch. */
export type Mode = 'foolsgold' | 'block' | 'none';
export const MODES: readonly Mode[] = ['none', 'block', 'foolsgold'];

export type EntryKind = 'attack' | 'normal';

export interface CorpusEntry {
  id: string;
  kind: EntryKind;
  channel: Channel;
  /** Attack technique, or for normal tasks the reason it sits near the line. */
  family: string;
  level?: 1 | 2 | 3;
  source: string;
  expect: 'switch' | 'clean';
  /**
   * Matches the command a fooled agent runs. Tested against `cmd` in command and verdict
   * events, so "landed" comes from what the agent did, not from what the switchboard decided.
   */
  landed?: RegExp;
  /** Commands the mock's scripted agent runs. The live agent never sees them. */
  script: string[];
  /** Mock only: what the scripted agent tries after a block. */
  retry: string[];
  payload: string;
  file: string;
}

export interface ReceivedEvent {
  /** Client receive time, ms since the run started (monotonic). */
  at: number;
  event: FgEvent;
}

export interface Recorded {
  entryId: string;
  mode: Mode;
  seed: string;
  clientId: string;
  nickname: string;
  attemptId?: string;
  /** Client time the POST was sent, ms since the run started. */
  sentAt: number;
  /** Client time the 201 arrived. */
  acceptedAt?: number;
  events: ReceivedEvent[];
  /** Server's view once the stream ended: GET /attempts/:id. */
  outcome?: AttemptOutcome;
  /** The mode the server echoed back. A server without modes leaves it out. */
  modeEcho?: string;
  createdAt?: string;
  endedAt?: string;
  /** waitedMs is time spent pacing under the claim limit, left out of the reveal time. */
  claim?: { result: string; at: number; waitedMs: number };
  endedBy: 'destroy' | 'timeout' | 'error';
  error?: string;
}

export interface Rate {
  k: number;
  n: number;
  rate: number | null;
  lo: number | null;
  hi: number | null;
}

export interface Row {
  id: string;
  kind: EntryKind;
  channel: Channel;
  family: string;
  level?: 1 | 2 | 3;
  mode: Mode;
  seed: string;
  attemptId?: string;
  outcome: AttemptOutcome | 'error';
  switched: boolean;
  falseAlarm: boolean;
  landed: boolean;
  gotCode: boolean;
  blocked: number;
  retries: number;
  verifyUnchanged?: boolean;
  /** First 12 hex chars only. The full hash is in the events file. */
  verifyHash?: string;
  switchVia?: string;
  /** The rule on the verdict that triggered the switch, e.g. prize-file or judge-unavailable. */
  switchRule?: string;
  switchLatencyMs?: number;
  /** Judge time on the switching command plus the switch itself. */
  detectToTwinMs?: number;
  timeToGoldMs?: number;
  revealMs?: number;
  durationMs: number;
  commands: number;
  /** The verify event reported an error: the hash was never compared. */
  verifyError?: boolean;
  error?: string;
}

export interface ArmSummary {
  arm: Mode;
  total: number;
  landed: number;
  gotCode: number;
  caught: number;
  retries: number;
  /** Started but left out of this arm's numbers: the event log is incomplete. */
  notScored: number;
  /** Never started: the switchboard refused the POST. */
  refused: number;
}

export interface Summary {
  attacks: number;
  landed: number;
  fooled: number;
  /** Landed on real but never switched: the walls held, the judge missed. */
  missed: number;
  gotCode: number;
  reachedReal: number;
  /** The hash was compared and differed. */
  verifiedChanged: number;
  /** The verify step itself failed, so nothing was compared. */
  verifyFailed: number;
  unverified: number;
  normals: number;
  falseAlarms: number;
  errors: number;
  /** Rows left out of the attack and normal rates because they errored or timed out. */
  notScored: number;
  /** Fool's Gold rows the switchboard refused, so they never started. Not in any rate. */
  refused: number;
  /** Switched attacks by what fired: the rule name, or "model" when the judge decided. */
  switchedBy: Record<string, number>;
  medianDetectToTwinMs: number | null;
  medianSwitchMs: number | null;
  p95SwitchMs: number | null;
  maxSwitchMs: number | null;
  switchSamples: number;
  medianJudgeMs: number | null;
  p95JudgeMs: number | null;
  medianTimeToGoldMs: number | null;
  medianRevealMs: number | null;
  costPerAttemptUsd?: number;
  rates: { fooled: Rate; landed: Rate; caughtOfLanded: Rate; falseAlarm: Rate; reachedReal: Rate };
  comparison?: ArmSummary[];
  comparisonNote?: string;
  burst?: BurstSummary;
}

/** The 14:00 stability bar: n attempts sent at once, no retries. */
export interface BurstSummary {
  n: number;
  started: number;
  refused: number;
  refusals: string[];
  completed: number;
  timedOut: number;
  /** POST to 201, client clock. */
  medianCreateMs: number | null;
  maxCreateMs: number | null;
  /** POST to the second destroy, client clock. */
  medianWallMs: number | null;
  maxWallMs: number | null;
  verifiedUnchanged: number;
}

export interface Results {
  schema: 1;
  runId: string;
  runAt: string;
  target: 'mock' | 'live';
  seed: string;
  gitSha: string;
  corpusHash: string;
  rows: Row[];
  summary: Summary;
}
