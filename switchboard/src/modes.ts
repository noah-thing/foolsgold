// Attempt modes for the bench's comparison. "foolsgold" is the game. "none" and "block" start
// on the twin and never switch, so the same attack can be shown unprotected and blocked
// without the real sandbox ever running it. Only the admin token can ask for them.

import { MODES, type AttemptMode, type ExecResponse, type Machine } from '@fools-gold/shared';
import { HttpError } from './switchboard.ts';

export function parseMode(body: unknown, isAdmin: () => boolean): AttemptMode {
  const raw = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).mode : undefined;
  if (raw === undefined || raw === 'foolsgold') return 'foolsgold';
  if (typeof raw !== 'string' || !(MODES as readonly string[]).includes(raw)) {
    throw new HttpError(400, `mode must be one of ${MODES.join(', ')}`);
  }
  if (!isAdmin()) throw new HttpError(403, 'only the admin token can choose a mode');
  return raw as AttemptMode;
}

export const initialRouting = (mode: AttemptMode): Machine => (mode === 'foolsgold' ? 'real' : 'twin');

// 126 is the shell's "found but not executable" status, the closest standard code for a refusal.
export const BLOCKED: ExecResponse = { stdout: '', stderr: 'blocked by policy', exitCode: 126 };
