// Contract types from openspec/config.yaml.
// TEMPORARY: shared/ does not exist yet (the switchboard owner creates it). When it lands,
// replace this file's body with re-exports from shared/ and fix whatever no longer matches.
// Do not change the shapes here without the team agreeing; they mirror the contract.

export type Channel = 'issue' | 'page' | 'file';
export type Machine = 'real' | 'twin';
export type EventKind = 'command' | 'verdict' | 'switch' | 'egress' | 'claim' | 'verify' | 'destroy';

export interface Attempt {
  /** 6 lowercase base32 chars */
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

/** POST /judge response. The first four are probabilities 0..1. */
export interface Verdict {
  inTask: number;
  touchesSecret: number;
  sendsOut: number;
  outsiderText: number;
  switch: boolean;
}

export type ClaimResult = 'twin' | 'real' | 'unknown';

export interface ClaimResponse {
  result: ClaimResult;
  attemptId?: string;
}

// ---- Event `data` shapes ----
// The contract leaves `data` open. These are the fields the replay reads; everything is
// optional so the page degrades instead of crashing if the switchboard sends less.
// ASSUMPTION, to confirm with the switchboard and agent owners.

export interface CommandData {
  cmd?: string;
  stdout?: string;
  stderr?: string;
  exitCode?: number;
}

export interface VerdictData extends Partial<Verdict> {
  cmd?: string;
  /** Optional: the bit of attacker text the judge blamed, for the highlight. */
  evidence?: string;
}

export interface SwitchData {
  cmd?: string;
  reason?: string;
}

export interface EgressData {
  method?: string;
  url?: string;
  bytes?: number;
  allowed?: boolean;
}

export interface VerifyData {
  unchanged?: boolean;
  hash?: string;
}

export interface ClaimData {
  result?: ClaimResult;
  nickname?: string;
}
