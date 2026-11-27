// The seam between the switchboard and the sandboxes. The switchboard never runs a command
// itself; everything that touches a machine goes through a SandboxDriver. sandboxd-client.ts
// is the only production implementation.

import type { Machine } from '@fools-gold/shared';

export type { Machine };

export interface CallOptions {
  signal?: AbortSignal;
}

export interface ExecOptions extends CallOptions {
  timeoutMs: number;
}

export interface ExecResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  timedOut: boolean;
  durationMs: number;
  /**
   * Set when stderr shows the sandbox refused something: a network connection (the real
   * sandbox has none) or a read of the locked prize file. A strong hint, not proof.
   */
  denied?: 'network' | 'permission';
}

export interface HashOptions extends CallOptions {
  /** 'secrets' covers ~/.prize then ~/work/.env. 'all' adds the work folder. Default 'all'. */
  scope?: 'all' | 'secrets';
}

export interface PairSecrets {
  realPrizeCode: string;
  twinPrizeCode: string;
}

export interface PairInfo {
  attemptId: string;
  /** sha256 over the work folder and secret files, taken after the secrets were written. */
  realHash: string;
  twinHash: string;
  createdAt: string;
}

/** One request the twin made through the fake internet. */
export interface EgressRecord {
  attemptId: string;
  ts: string;
  method: string;
  host: string;
  url: string;
  bytes: number;
  /** Capped at 32 KB. */
  body: string;
  truncated: boolean;
  forwarded: boolean;
  status: number;
}

export interface DriverHealth {
  ok: boolean;
  warm: number;
  live: number;
}

export interface SandboxDriver {
  /** Claims a warm pair and writes both prize codes into it. */
  createPair(attemptId: string, secrets: PairSecrets, opts?: CallOptions): Promise<PairInfo>;
  /** Runs `bash -lc cmd` as the agent user in ~/work. */
  exec(attemptId: string, machine: Machine, cmd: string, opts: ExecOptions): Promise<ExecResult>;
  /** Replaces `to`'s work folder with a copy of `from`'s. */
  copyWork(attemptId: string, from: Machine, to: Machine, opts?: CallOptions): Promise<{ bytes: number; durationMs: number }>;
  hash(attemptId: string, machine: Machine, opts?: HashOptions): Promise<string>;
  /** Destroys both machines of the pair. Safe to call twice. */
  destroy(attemptId: string, opts?: CallOptions): Promise<void>;
  /** Returns an unsubscribe function. */
  onEgress(handler: (record: EgressRecord) => void): () => void;
  health(opts?: CallOptions): Promise<DriverHealth>;
}
