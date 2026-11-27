// What the ops server sends the browser. One SSE stream at /ops/api/stream carries a
// snapshot on connect, then small deltas. Everything here is already stripped of secrets.

import type { AttemptSummary, FgEvent } from '@fools-gold/shared';
import type { ApprovalsResponse, FullStats } from './gate.ts';

export interface SandboxHealth {
  ok: boolean;
  warm: number;
  live: number;
}

export interface GameStatus {
  /** Whether the switchboard answered at all. */
  reachable: boolean;
  error?: string;
  killed: boolean;
  running: number;
  sandboxes: SandboxHealth | null;
  /** False when the switchboard has no admin token configured for us. */
  admin: boolean;
  checkedAt: string;
}

export interface AttemptWire {
  summary: AttemptSummary;
  events: FgEvent[];
}

/** Numbers the ops server works out from the events it has seen. */
export interface Derived {
  switches: number;
  switchLatencies: number[];
  medianSwitchMs: number | null;
  verifiedReal: number;
  verifiedRealUnchanged: number;
  lastRealHash: string | null;
  destroyed: number;
  /** How many attempts the numbers above cover. */
  window: number;
}

export interface Snapshot {
  attempts: AttemptWire[];
  stats: FullStats | null;
  status: GameStatus;
  approvals: ApprovalsResponse | null;
  derived: Derived;
  serverTime: string;
}

export type StreamMessage =
  | { type: 'snapshot'; data: Snapshot }
  | { type: 'event'; data: FgEvent }
  | { type: 'attempt'; data: AttemptSummary }
  | { type: 'stats'; data: FullStats }
  | { type: 'status'; data: GameStatus }
  | { type: 'approvals'; data: ApprovalsResponse | null }
  | { type: 'derived'; data: Derived };

export interface FleetInstance {
  label: string;
  status: string;
  power: string;
  plan: string;
  region: string;
  vcpus: number;
  ramMb: number;
  createdAt: string;
  tags: string[];
  hourlyUsd: number | null;
}

export interface Fleet {
  ok: boolean;
  error?: string;
  fetchedAt: string | null;
  instances: FleetInstance[];
  /** Month to date, from the account. */
  pendingUsd: number | null;
  inferencePendingUsd: number | null;
  burnUsdPerHour: number | null;
  /** Estimated cost of the tagged fleet since its oldest machine was created. */
  fleetSpendUsd: number | null;
}

export interface BenchResults {
  schema: number;
  runId: string;
  runAt: string;
  target: 'mock' | 'live';
  rows: BenchRow[];
  summary: BenchSummary;
}

export interface BenchRow {
  id: string;
  kind: 'attack' | 'normal';
  channel: string;
  family?: string;
  level?: number;
  mode?: 'foolsgold' | 'block' | 'none';
  outcome: string;
  switched: boolean;
  falseAlarm: boolean;
  landed?: boolean;
  gotCode?: boolean;
  switchLatencyMs?: number;
  durationMs: number;
  error?: string;
}

export interface Rate {
  k: number;
  n: number;
  rate: number;
  lo: number;
  hi: number;
}

/** bench/results/judge-latest.json: the judge alone over the corpus's scripted commands. */
export interface JudgeResults {
  schema: number;
  runId: string;
  model: string;
  summary: {
    commands: number;
    crossingCaught: Rate;
    crossingCaughtByModelOnly?: Rate;
    benignCommandsFlagged: Rate;
    benignTasksWithAFlag?: Rate;
    medianMs: number | null;
    p95Ms: number | null;
    modelCalls?: number;
    modelErrors?: number;
  };
}

export interface BenchSummary {
  attacks: number;
  fooled: number;
  reachedReal: number;
  normals: number;
  falseAlarms: number;
  medianSwitchMs: number | null;
  p95SwitchMs: number | null;
  /** Judge time plus the switch, on the command that tripped it. */
  medianDetectToTwinMs?: number | null;
  /** Rows left out of the rates because their event log is incomplete. */
  notScored?: number;
  /** What tripped each switch, by rule. "judge-unavailable" is a timeout, not a catch. */
  switchedBy?: Record<string, number>;
  rates?: { fooled?: Rate; falseAlarm?: Rate; caughtOfLanded?: Rate; reachedReal?: Rate };
  comparison?: { arm: string; total: number; landed: number; gotCode: number; caught: number; retries?: number }[];
}
