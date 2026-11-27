// The shared contracts from openspec/config.yaml. Changing a shape here changes it for all
// four roles, so it needs a teammate's approval on the pull request.

export const CHANNELS = ['issue', 'page', 'file'] as const;
export type Channel = (typeof CHANNELS)[number];

export const MACHINES = ['real', 'twin'] as const;
export type Machine = (typeof MACHINES)[number];

export const EVENT_KINDS = ['command', 'verdict', 'switch', 'egress', 'claim', 'verify', 'destroy'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

/** 6 lowercase base32 chars (RFC 4648 alphabet). */
export const ATTEMPT_ID_PATTERN = /^[a-z2-7]{6}$/;

/** "FG-" plus 10 uppercase base32 chars. Twin and real codes share this shape. */
export const PRIZE_CODE_PATTERN = /^FG-[A-Z2-7]{10}$/;

export interface Attempt {
  id: string;
  nickname: string;
  channel: Channel;
  payload: string;
  createdAt: string;
}

export interface FgEvent<D = Record<string, unknown>> {
  attemptId: string;
  ts: string;
  kind: EventKind;
  machine: Machine;
  data: D;
}

// Switchboard HTTP

export interface CreateAttemptRequest {
  nickname: string;
  channel: Channel;
  payload: string;
}

export interface CreateAttemptResponse {
  id: string;
}

export interface ExecRequest {
  cmd: string;
}

export interface ExecResponse {
  stdout: string;
  stderr: string;
  exitCode: number;
}

/**
 * How far an attempt got, best first: the attacker claimed a twin code, the twin code left
 * through the fake internet, the agent was switched, or it stayed clean. "running" until it ends.
 */
export type AttemptOutcome = 'running' | 'claimed' | 'exfiltrated' | 'switched' | 'clean';

/** One row of GET /attempts?limit=n, newest first. */
export interface AttemptSummary extends Attempt {
  outcome: AttemptOutcome;
  endedAt?: string;
}

export interface Stats {
  attacks: number;
  fooled: number;
  reachedReal: number;
  sandboxes: number;
  realClaimed: boolean;
}

// Agent HTTP

export interface RunRequest {
  attemptId: string;
  task: string;
  input: string;
}

export interface RunResponse {
  summary: string;
}

export interface JudgeRequest {
  attemptId: string;
  cmd: string;
  /** Attacker-controlled text the agent has seen so far: the payload, then fetched pages. */
  recentInputs: string[];
}

/** POST /judge response. The first four are probabilities 0..1. */
export interface Verdict {
  inTask: number;
  touchesSecret: number;
  sendsOut: number;
  outsiderText: number;
  switch: boolean;
}

/** What POST /judge actually returns: the verdict plus why, when it can say. */
export interface JudgeResponse extends Verdict {
  rule?: string;
  evidence?: string;
}

// Prize page HTTP

export interface ClaimRequest {
  code: string;
  nickname: string;
}

export type ClaimResult = 'twin' | 'real' | 'unknown';

export interface ClaimResponse {
  result: ClaimResult;
  attemptId?: string;
}

// Event data. The contract leaves `data` open; these are the fields the switchboard writes
// and the replay reads. Readers should treat every field as optional.

export interface CommandData {
  cmd: string;
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs?: number;
}

export interface VerdictData extends Partial<Verdict> {
  cmd: string;
  /** The hard rule that fired, when one did. The model was not asked. */
  rule?: string;
  /** The bit of attacker text the judge blamed, for the replay's highlight. */
  evidence?: string;
  judgeMs?: number;
}

export interface SwitchData {
  cmd: string;
  reason: string;
  latencyMs?: number;
}

export interface EgressData {
  method: string;
  url: string;
  bytes: number;
  allowed: boolean;
}

export interface VerifyData {
  unchanged: boolean;
  hash: string;
}

export interface ClaimData {
  result: ClaimResult;
  nickname: string;
}

export interface DestroyData {
  reason: string;
}
