// The approve gate types now live in the shared contract (#17).

import type { Stats } from '@fools-gold/shared';

export type {
  ApprovalActor,
  ApprovalData,
  ApprovalDecision,
  ApprovalDecisionRequest,
  ApprovalItem,
  ApprovalPolicy,
  ApprovalsResponse,
  ApprovalState,
  ApprovalTier,
} from '@fools-gold/shared';

/** Stats already carries the optional gate fields; the alias keeps the console's imports short. */
export type FullStats = Stats;
