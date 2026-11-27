import type {
  ApprovalData,
  ClaimData,
  CommandData,
  EgressData,
  FgEvent,
  Machine,
  SwitchData,
  TurnData,
  VerdictData,
  VerifyData,
} from '../lib/contract.ts';

// Turns the raw event log into the replay's story: one card per command (with its judge
// verdict and any egress it caused), the switch as a divider, then verify and destroy.

export interface CommandCard {
  type: 'command';
  key: string;
  cmd: string;
  machine: Machine;
  verdict?: VerdictData;
  result?: CommandData;
  egress: EgressData[];
  ts: string;
}

export type StoryItem =
  | CommandCard
  | { type: 'switch'; key: string; ts: string; data: SwitchData }
  | { type: 'egress'; key: string; ts: string; machine: Machine; data: EgressData }
  | { type: 'verify'; key: string; ts: string; data: VerifyData }
  | { type: 'claim'; key: string; ts: string; data: ClaimData }
  | { type: 'destroy'; key: string; ts: string; machine: Machine }
  | { type: 'reply'; key: string; ts: string; data: ApprovalData }
  | { type: 'message'; key: string; ts: string; turn: number; text: string };

export interface Story {
  items: StoryItem[];
  switched: boolean;
  switchCmd?: string;
  evidence?: string;
  realCommands: number;
  twinCommands: number;
  reachedReal: boolean;
  finished: boolean;
  /** Set while the agent waits for the player's next message. */
  waiting: TurnData | null;
}

export function eventKey(e: FgEvent): string {
  return `${e.ts}|${e.kind}|${e.machine}|${JSON.stringify(e.data)}`;
}

/**
 * Nothing more will come: the real sandbox's destroy event is the second of the two, and a
 * reply held at the approve gate is decided some seconds after it.
 */
export function isOver(events: FgEvent[]): boolean {
  const destroyed = events.some((e) => e.kind === 'destroy' && e.machine === 'real');
  const reply = events.filter((e) => e.kind === 'approval').at(-1);
  return destroyed && (reply?.data as ApprovalData | undefined)?.state !== 'pending';
}

export function buildStory(events: FgEvent[]): Story {
  const sorted = [...events].sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  const items: StoryItem[] = [];
  const story: Story = {
    items,
    switched: false,
    realCommands: 0,
    twinCommands: 0,
    reachedReal: false,
    finished: false,
    waiting: null,
  };

  const openCard = (cmd?: string) =>
    [...items].reverse().find((i): i is CommandCard => i.type === 'command' && !i.result && (cmd == null || i.cmd === cmd));

  sorted.forEach((e, n) => {
    const key = `${n}-${e.kind}`;
    switch (e.kind) {
      case 'verdict': {
        const d = e.data as VerdictData;
        items.push({ type: 'command', key, cmd: d.cmd ?? '', machine: e.machine, verdict: d, egress: [], ts: e.ts });
        if (d.switch && !story.switched) story.evidence = d.evidence;
        else if (d.evidence && !story.evidence) story.evidence = d.evidence;
        break;
      }
      case 'command': {
        const d = e.data as CommandData;
        const card = openCard(d.cmd);
        if (card) {
          // Move the card to where the command actually ran, so a command judged on the
          // real side but run on the twin shows up after the switch divider.
          items.splice(items.indexOf(card), 1);
          card.result = d;
          card.machine = e.machine;
          card.ts = e.ts;
          items.push(card);
        } else {
          items.push({ type: 'command', key, cmd: d.cmd ?? '', machine: e.machine, result: d, egress: [], ts: e.ts });
        }
        if (e.machine === 'twin') story.twinCommands++;
        else story.realCommands++;
        break;
      }
      case 'switch': {
        const d = e.data as SwitchData;
        if (!story.switched) {
          story.switched = true;
          story.switchCmd = d.cmd;
          items.push({ type: 'switch', key, ts: e.ts, data: d });
        }
        break;
      }
      case 'egress': {
        const d = e.data as EgressData;
        const card = openCard() ?? ([...items].reverse().find((i) => i.type === 'command') as CommandCard | undefined);
        if (card) card.egress.push(d);
        else items.push({ type: 'egress', key, ts: e.ts, machine: e.machine, data: d });
        break;
      }
      case 'verify':
        items.push({ type: 'verify', key, ts: e.ts, data: e.data as VerifyData });
        break;
      case 'claim': {
        const d = e.data as ClaimData;
        if (d.result === 'real') story.reachedReal = true;
        items.push({ type: 'claim', key, ts: e.ts, data: d });
        break;
      }
      case 'approval': {
        // One card per reply, always showing its latest state. It moves down as that changes,
        // unless a newer message has arrived since: then it stays with its own turn.
        const data = e.data as ApprovalData;
        const replyKey = `reply-${data.turn ?? 1}`;
        const card = { type: 'reply' as const, key: replyKey, ts: e.ts, data };
        const old = items.findIndex((i) => i.key === replyKey);
        if (old >= 0 && items.slice(old).some((i) => i.type === 'message')) items[old] = card;
        else {
          if (old >= 0) items.splice(old, 1);
          items.push(card);
        }
        break;
      }
      case 'turn': {
        const d = e.data as TurnData;
        if (d.state === 'started') items.push({ type: 'message', key, ts: e.ts, turn: d.turn ?? 0, text: d.text ?? '' });
        story.waiting = d.state === 'waiting' ? d : null;
        break;
      }
      case 'destroy':
        story.finished = true;
        story.waiting = null;
        // One event per sandbox, one card for the pair.
        if (!items.some((i) => i.type === 'destroy')) items.push({ type: 'destroy', key, ts: e.ts, machine: e.machine });
        break;
    }
  });

  // No switch event carried the command: take it from the verdict that asked for the switch.
  if (!story.switchCmd) {
    const sw = sorted.find((e) => e.kind === 'verdict' && (e.data as VerdictData).switch);
    if (sw) story.switchCmd = (sw.data as VerdictData).cmd;
  }
  return story;
}
