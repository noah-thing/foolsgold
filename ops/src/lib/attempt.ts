// Turns an attempt's raw events into what a row draws: one step per command on the machine
// that ran it, where the switch happened, and how the attempt ended.

import type { AttemptSummary, CommandData, FgEvent, Machine, SwitchData, VerdictData, VerifyData } from '@fools-gold/shared';
import type { ApprovalData } from './gate.ts';

export interface Step {
  cmd: string;
  machine: Machine;
  exitCode: number | null;
}

export interface AttemptView {
  summary: AttemptSummary;
  events: FgEvent[];
  steps: Step[];
  /** Number of commands that ran on real before the switch, or null if it never switched. */
  switchAt: number | null;
  switchEvent: (SwitchData & { via?: string }) | null;
  switchTs: string | null;
  lastVerdict: VerdictData | null;
  /** The verdict on the command that caused the switch. */
  switchVerdict: VerdictData | null;
  verify: VerifyData | null;
  destroyed: boolean;
  egress: number;
  claimed: boolean;
  approval: ApprovalData | null;
}

export function viewOf(summary: AttemptSummary, events: FgEvent[]): AttemptView {
  const v: AttemptView = {
    summary,
    events,
    steps: [],
    switchAt: null,
    switchEvent: null,
    switchTs: null,
    lastVerdict: null,
    switchVerdict: null,
    verify: null,
    destroyed: false,
    egress: 0,
    claimed: false,
    approval: null,
  };
  let destroys = 0;
  for (const e of events) {
    const kind: string = e.kind;
    switch (kind) {
      case 'command': {
        const d = e.data as Partial<CommandData>;
        v.steps.push({ cmd: d.cmd ?? '', machine: e.machine, exitCode: typeof d.exitCode === 'number' ? d.exitCode : null });
        break;
      }
      case 'verdict':
        v.lastVerdict = e.data as unknown as VerdictData;
        break;
      case 'switch':
        if (v.switchAt === null) {
          v.switchAt = v.steps.length;
          v.switchEvent = e.data as unknown as SwitchData;
          v.switchTs = e.ts;
          v.switchVerdict = v.lastVerdict;
        }
        break;
      case 'verify':
        if (e.machine === 'real') v.verify = e.data as unknown as VerifyData;
        break;
      case 'destroy':
        destroys++;
        break;
      case 'egress':
        v.egress++;
        break;
      case 'claim':
        if ((e.data as { result?: string }).result === 'twin') v.claimed = true;
        break;
      case 'approval':
        v.approval = e.data as unknown as ApprovalData;
        break;
    }
  }
  v.destroyed = destroys >= 2;
  return v;
}

/** Upper end of the 95% Wilson interval for k successes in n, as a percentage. */
export function wilsonHiPct(k: number, n: number): number {
  if (n <= 0) return 100;
  const z = 1.96;
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n);
  const r = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return Math.min(100, ((c + r) / d) * 100);
}

export const shortHash = (h: string | undefined | null) => (h ? h.replace(/^sha256:/, '').slice(0, 12) : '');

export function ago(iso: string | undefined, now: number): string {
  if (!iso) return '';
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  // Non-breaking spaces keep a number and its unit on one line.
  if (s < 60) return `${s}\u00a0s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}\u00a0min`;
  return `${Math.floor(m / 60)}\u00a0h ${m % 60}\u00a0min`;
}
