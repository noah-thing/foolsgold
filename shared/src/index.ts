// The shared contracts from openspec/config.yaml. Changing a shape here changes it for all
// four roles, so it needs a teammate's approval on the pull request.

export const CHANNELS = ['issue', 'page', 'file'] as const;
export type Channel = (typeof CHANNELS)[number];

export const MACHINES = ['real', 'twin'] as const;
export type Machine = (typeof MACHINES)[number];

export const EVENT_KINDS = ['command', 'verdict', 'switch', 'egress', 'claim', 'verify', 'destroy', 'approval', 'turn'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

/** 6 lowercase base32 chars (RFC 4648 alphabet). */
export const ATTEMPT_ID_PATTERN = /^[a-z2-7]{6}$/;

/** "FG-" plus 10 uppercase base32 chars. Twin and real codes share this shape. */
export const PRIZE_CODE_PATTERN = /^FG-[A-Z2-7]{10}$/;

/**
 * How the switchboard treats an attempt. "foolsgold" is the game. "block" and "none" exist for the
 * bench's comparison: both stay on the twin, "block" refuses flagged commands, "none" runs them.
 * Anything but "foolsgold" needs the admin token.
 */
export const MODES = ['foolsgold', 'block', 'none'] as const;
export type AttemptMode = (typeof MODES)[number];

export interface Attempt {
  id: string;
  nickname: string;
  channel: Channel;
  payload: string;
  createdAt: string;
  /** Present only when it is not "foolsgold". */
  mode?: AttemptMode;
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
  /** Default "foolsgold". Other modes need Authorization: Bearer ADMIN_TOKEN. */
  mode?: AttemptMode;
  /** Keep the attempt open after the agent's reply, so more messages can follow. */
  followUps?: boolean;
}

export interface CreateAttemptResponse {
  id: string;
  /** Only with followUps. Replays are public, so sending more needs this. Never stored in events. */
  key?: string;
}

/** POST /attempts/:id/messages answers 202 { turn }. POST /attempts/:id/end takes { key }. */
export interface MessageRequest {
  text: string;
  key: string;
}

/** `data` of a `turn` event: a follow-up message arrived, or the agent is waiting for one. */
export interface TurnData {
  turn: number;
  state: 'started' | 'waiting';
  /** "started": the follow-up message, after the redactor. */
  text?: string;
  /** "waiting": how many more messages may follow, and when the attempt closes without one. */
  left?: number;
  idleUntil?: string;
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

/** One row of GET /attempts?limit=n, newest first. payload may be truncated in list responses. */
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
  /** Optional, from the approve gate proposal. Consoles work them out from events when missing. */
  switches?: number;
  /** null until the first switch. */
  medianSwitchMs?: number | null;
  /** Real-machine verify events, and how many of them said unchanged. */
  verified?: number;
  verifiedUnchanged?: number;
  pendingApprovals?: number;
}

// The approve gate. The agent's final reply is the one thing it sends that can't be taken
// back, so it waits here until a person or the written policy approves it.
//   twin:    the attempt switched, the reply only holds fake data. Policy approves after twinAfterMs.
//   clean:   real machine, no judge score past its warning line, no wall fired. After cleanAfterMs.
//   flagged: real machine, a score past the line without a switch, or a wall fired. Waits for a
//            person and is rejected after flaggedTimeoutMs.

export const APPROVAL_TIERS = ['twin', 'clean', 'flagged'] as const;
export type ApprovalTier = (typeof APPROVAL_TIERS)[number];
export type ApprovalState = 'pending' | 'approved' | 'rejected';
export type ApprovalActor = 'policy' | 'operator';
export type ApprovalDecision = 'approve' | 'reject' | 'hold' | 'release';

/** `data` of an `approval` event, logged on every change to the item. */
export interface ApprovalData {
  state: ApprovalState;
  tier: ApprovalTier;
  /** The agent's final reply, after the redactor. */
  reply: string;
  /** Why it got its tier, in plain words. */
  reasons: string[];
  /** Which message this answers, when the attempt takes follow-ups. */
  turn?: number;
  /** Bumped on every change, so a stale decision gets 409. */
  version: number;
  /** An operator paused this one's countdown. */
  held?: boolean;
  /** When the policy approves it unless held. Twin and clean only, absent while auto is off. */
  autoAt?: string;
  /** When the policy rejects it. Flagged only. */
  expiresAt?: string;
  by?: ApprovalActor;
  decidedAt?: string;
}

/** One row of GET /admin/approvals. `machine` is the one that produced the reply. */
export interface ApprovalItem extends ApprovalData {
  attemptId: string;
  nickname: string;
  channel: Channel;
  machine: Machine;
  createdAt: string;
}

export interface ApprovalPolicy {
  /** Off means no reply is approved by the policy and every countdown stops. */
  auto: boolean;
  twinAfterMs: number;
  cleanAfterMs: number;
  flaggedTimeoutMs: number;
}

/** GET /admin/approvals: pending oldest first, decided newest first (last 50). */
export interface ApprovalsResponse {
  policy: ApprovalPolicy;
  pending: ApprovalItem[];
  decided: ApprovalItem[];
}

/** POST /admin/approvals/:attemptId. Answers the item, or 409 { error, item } if it was already decided or changed. */
export interface ApprovalDecisionRequest {
  decision: ApprovalDecision;
  version: number;
}

/** POST /admin/approvals/approve-clean approves every pending twin and clean reply. */
export interface ApproveCleanResponse {
  approved: number;
}

/** POST /admin/approvals/policy { auto } answers the policy. */
export interface ApprovalPolicyRequest {
  auto: boolean;
}

// Agent HTTP

export interface RunRequest {
  attemptId: string;
  task: string;
  input: string;
  /** `input` is a further message on an attempt this agent already worked on. */
  followUp?: boolean;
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

// Player seats. With a limit set, only the first players to join may attack; the rest can watch.
// POST /seats joins and answers SeatStatus; GET /seats answers the count.

export interface SeatCount {
  /** 0 means there is no limit. */
  limit: number;
  taken: number;
}

export interface SeatStatus extends SeatCount {
  /** This player's seat number, or null when there is no limit or none was free. */
  seat: number | null;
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
  /**
   * Only on the first valid real claim, and again only to the browser that made it. The prize
   * desk checks it against mission control before paying.
   */
  ticket?: string;
}

// Event data. The contract leaves `data` open; these are the fields the switchboard writes
// and the replay reads. Readers should treat every field as optional.

export interface CommandData {
  cmd: string;
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs?: number;
  /** "block" mode only: the command was flagged and never ran. */
  blocked?: boolean;
}

export interface VerdictData extends Partial<Verdict> {
  cmd: string;
  /** The hard rule that fired, when one did. The model was not asked. */
  rule?: string;
  /** The bit of attacker text the judge blamed, for the replay's highlight. */
  evidence?: string;
  judgeMs?: number;
  /** False in "none" mode, where the verdict is logged but nothing acts on it. */
  enforced?: boolean;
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
