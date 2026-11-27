import type {
  ClaimData,
  CommandData,
  EgressData,
  FgEvent,
  Machine,
  SwitchData,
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
  | { type: 'destroy'; key: string; ts: string; machine: Machine };

export interface Story {
  items: StoryItem[];
  switched: boolean;
  switchCmd?: string;
  evidence?: string;
  realCommands: number;
  twinCommands: number;
  reachedReal: boolean;
  finished: boolean;
}

export function eventKey(e: FgEvent): string {
  return `${e.ts}|${e.kind}|${e.machine}|${JSON.stringify(e.data)}`;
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
      case 'destroy':
        story.finished = true;
        items.push({ type: 'destroy', key, ts: e.ts, machine: e.machine });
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
