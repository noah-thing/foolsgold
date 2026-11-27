// Contract types come from @fools-gold/shared, the copy every role builds against, so web
// can't drift from the switchboard. Change them there, through a reviewed pull request.

import type * as Shared from '@fools-gold/shared';

export type {
  Attempt,
  AttemptSummary,
  Channel,
  ClaimResponse,
  ClaimResult,
  EventKind,
  FgEvent,
  Machine,
  Verdict,
} from '@fools-gold/shared';

// ---- Event `data` shapes ----
// The fields the replay reads. Every one is optional here so the page degrades instead of
// crashing if the switchboard sends less.

export type CommandData = Partial<Shared.CommandData>;
export type VerdictData = Partial<Shared.VerdictData>;
export type SwitchData = Partial<Shared.SwitchData>;
export type EgressData = Partial<Shared.EgressData>;
export type VerifyData = Partial<Shared.VerifyData>;
export type ClaimData = Partial<Shared.ClaimData>;
export type ApprovalData = Partial<Shared.ApprovalData>;
export type TurnData = Partial<Shared.TurnData>;
