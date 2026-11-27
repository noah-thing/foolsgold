// The approve gate as proposed in openspec/changes/add-mission-control/design.md. These
// shapes are waiting on the contract PR; when they land in @fools-gold/shared, replace this
// file with re-exports from there.

import type { Channel, Machine, Stats } from '@fools-gold/shared';

export type ApprovalTier = 'twin' | 'clean' | 'flagged';
export type ApprovalState = 'pending' | 'approved' | 'rejected';
export type ApprovalActor = 'policy' | 'operator';
export type ApprovalDecision = 'approve' | 'reject' | 'hold' | 'release';

/** `data` of an `approval` event. */
export interface ApprovalData {
  state: ApprovalState;
  tier: ApprovalTier;
  /** The agent's final reply, the thing the gate holds back. */
  reply: string;
  reasons: string[];
  /** Bumped on every change, so a stale decision can be refused. */
  version: number;
  held?: boolean;
  /** When the policy approves it, if nobody holds it. Twin and clean only. */
  autoAt?: string;
  /** When the policy rejects it. Flagged only. */
  expiresAt?: string;
  by?: ApprovalActor;
  decidedAt?: string;
}

export interface ApprovalItem extends ApprovalData {
  attemptId: string;
  nickname: string;
  channel: Channel;
  machine: Machine;
  createdAt: string;
}

export interface ApprovalPolicy {
  auto: boolean;
  twinAfterMs: number;
  cleanAfterMs: number;
  flaggedTimeoutMs: number;
}

/** GET /admin/approvals */
export interface ApprovalsResponse {
  policy: ApprovalPolicy;
  pending: ApprovalItem[];
  decided: ApprovalItem[];
}

/** POST /admin/approvals/:attemptId */
export interface ApprovalDecisionRequest {
  decision: ApprovalDecision;
  version: number;
}

/** The optional /stats fields the proposal adds. */
export interface StatsExtra {
  switches?: number;
  medianSwitchMs?: number | null;
  verified?: number;
  verifiedUnchanged?: number;
  pendingApprovals?: number;
}

export type FullStats = Stats & StatsExtra;
