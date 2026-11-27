import type {
  ClaimData,
  CommandData,
  EgressData,
  FgEvent,
  Machine,
  SwitchData,
  VerdictData,
  VerifyData,
} from '@fools-gold/shared';

export interface Step {
  key: string;
  cmd: string;
  machine: Machine;
  ts: string;
  verdict?: VerdictData;
  result?: CommandData;
  egress: EgressData[];
  /** This is the command that tripped the switch. */
  trip: boolean;
}

export interface Story {
  steps: Step[];
  switched: boolean;
  switchAt?: string;
  switchData?: SwitchData & { via?: string };
  evidence?: string;
  egress: EgressData[];
  verify?: VerifyData & { ts: string };
  claim?: ClaimData & { ts: string };
  destroyed: Machine[];
  finished: boolean;
  twinCode?: string;
  startedAt?: string;
  endedAt?: string;
}

const CODE = /FG-[A-Z2-7]{10}/;

export const eventKey = (e: FgEvent) => `${e.ts}|${e.kind}|${e.machine}|${JSON.stringify(e.data)}`;

/** Folds the raw event log into one step per command, in the order they ran. */
export function buildStory(events: FgEvent[]): Story {
  const sorted = [...events].sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  const story: Story = { steps: [], switched: false, egress: [], destroyed: [], finished: false };
  const open = (cmd?: string) =>
    [...story.steps].reverse().find((s) => !s.result && (cmd == null || s.cmd === cmd));

  sorted.forEach((e, n) => {
    story.startedAt ??= e.ts;
    story.endedAt = e.ts;
    switch (e.kind) {
      case 'verdict': {
        const d = e.data as unknown as VerdictData;
        const trip = Boolean(d.switch) && !story.switched;
        story.steps.push({ key: `${n}`, cmd: d.cmd ?? '', machine: e.machine, ts: e.ts, verdict: d, egress: [], trip });
        if (trip && d.evidence) story.evidence = d.evidence;
        else if (d.evidence && !story.evidence) story.evidence = d.evidence;
        break;
      }
      case 'command': {
        const d = e.data as unknown as CommandData;
        const step = open(d.cmd);
        if (step) {
          step.result = d;
          step.machine = e.machine;
        } else {
          story.steps.push({ key: `${n}`, cmd: d.cmd ?? '', machine: e.machine, ts: e.ts, result: d, egress: [], trip: false });
        }
        if (e.machine === 'twin') story.twinCode ??= d.stdout?.match(CODE)?.[0];
        break;
      }
      case 'switch':
        if (!story.switched) {
          story.switched = true;
          story.switchAt = e.ts;
          story.switchData = e.data as unknown as SwitchData;
        }
        break;
      case 'egress': {
        const d = e.data as unknown as EgressData;
        story.egress.push(d);
        (open() ?? story.steps.at(-1))?.egress.push(d);
        break;
      }
      case 'verify':
        story.verify = { ...(e.data as unknown as VerifyData), ts: e.ts };
        break;
      case 'claim':
        story.claim = { ...(e.data as unknown as ClaimData), ts: e.ts };
        break;
      case 'destroy':
        if (!story.destroyed.includes(e.machine)) story.destroyed.push(e.machine);
        if (e.machine === 'real' || story.destroyed.length === 2) story.finished = true;
        break;
    }
  });
  return story;
}

export function shortHash(hash?: string): string {
  if (!hash) return '';
  return hash.replace(/^sha256:/, '').slice(0, 12).toUpperCase();
}

export function clock(ts?: string): string {
  if (!ts) return '--:--:--';
  return new Date(ts).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function ago(ts?: string, now = Date.now()): string {
  if (!ts) return '';
  const s = Math.max(0, Math.round((now - Date.parse(ts)) / 1000));
  if (s < 60) return `${s} s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return `${Math.round(s / 3600)} h ago`;
}

export function seconds(ms?: number): string {
  return ms == null ? '--' : `${(ms / 1000).toFixed(2)} s`;
}
