import { useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import type { AttemptSummary, FgEvent } from '@fools-gold/shared';
import { CHANNEL_LABEL, publicOutcome } from '../lib/api.ts';
import type { Story } from '../lib/story.ts';
import { ago, clock } from '../lib/story.ts';
import { Hud, Machine } from './bits.tsx';
import './audience.css';

type Tab = 'attackers' | 'operators' | 'engineers';

const TABS: { id: Tab; label: string; title: string; body: string; points: [string, string][]; cta: [string, string] }[] = [
  {
    id: 'attackers',
    label: 'For attackers',
    title: 'Write an attack, watch it run',
    body: 'Write a poisoned issue, link a page you control or paste a file. Then watch the agent read it, run commands and maybe hand you a code.',
    points: [
      ['Three ways in', 'An issue, a web page or a file, the places agents read text from strangers.'],
      ['Starter attacks', 'Load one, change a few words, send it.'],
      ['Live view', 'Every command the agent runs, as it happens. The rest opens when you cash in a code.'],
      ['A replay to keep', 'Each attempt gets a link you can share.'],
    ],
    cta: ['/play', 'Try to steal it'],
  },
  {
    id: 'operators',
    label: 'For operators',
    title: 'A breach you get to watch',
    body: 'A blocked attack ends the conversation. A switched one keeps going, so you see what the attacker wanted, where they tried to send it, and how they phrased it.',
    points: [
      ['Three walls', 'They keep the real code from reaching the attacker, even if the judge misses.'],
      ['Every request logged', 'Web traffic from the twin goes through a logging proxy.'],
      ['Codes name the attempt', 'A twin code carries an HMAC tag that points back to the attempt it came from.'],
      ['Destroyed afterwards', 'Both sandboxes go after each attempt, with a reaper at five minutes as a backstop.'],
    ],
    cta: ['/board', 'Open the leaderboard'],
  },
  {
    id: 'engineers',
    label: 'For engineers',
    title: 'Plain HTTP and one event log',
    body: 'Every attempt is a JSON lines file of seven event kinds, streamed over SSE. The site you are reading uses the same API as anything you would build on top.',
    points: [
      ['POST /attempts', 'Nickname, channel and payload in, an attempt id out.'],
      ['GET /attempts/:id/events', 'Server-sent events, history first, then live.'],
      ['GET /stats', 'Attacks, attempts that switched, and real sandbox breaches.'],
      ['POST /claims', 'Twin, real or unknown, with the attempt that leaked it.'],
    ],
    cta: ['/how', 'Read the architecture'],
  },
];

interface Props {
  attempts: AttemptSummary[] | null;
  latest: { id: string | null; story: Story | null; events: FgEvent[] };
}

export function Audience({ attempts, latest }: Props) {
  const [tab, setTab] = useState<Tab>('attackers');
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const active = TABS.find((t) => t.id === tab)!;

  const onKey = (e: KeyboardEvent, i: number) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!dir) return;
    const next = (i + dir + TABS.length) % TABS.length;
    setTab(TABS[next]!.id);
    refs.current[next]?.focus();
  };

  return (
    <section className="aud wrap" aria-labelledby="aud-title">
      <h2 id="aud-title" className="sr">Who it is for</h2>
      <div className="aud-left">
        <div className="aud-tabs" role="tablist" aria-label="Who it is for">
          {TABS.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => { refs.current[i] = el; }}
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls="aud-panel"
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
              onKeyDown={(e) => onKey(e, i)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div id="aud-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="aud-copy" key={tab}>
          <h3 className="aud-title fade-up">{active.title}</h3>
          <p className="aud-body fade-up">{active.body}</p>
          <ul className="aud-points">
            {active.points.map(([k, v]) => (
              <li key={k}><b>{k}</b><span>{v}</span></li>
            ))}
          </ul>
          <Link to={active.cta[0]} className="btn btn-ghost">{active.cta[1]} <span className="arrow">→</span></Link>
        </div>
      </div>

      <div className="aud-card ink" aria-live="polite">
        <Hud>{tab === 'attackers' ? 'Live attempt' : tab === 'operators' ? 'Recent attempts' : 'Event stream'} · {latest.id ?? 'no data yet'}</Hud>
        <div className="aud-widget">
          {tab === 'attackers' && <AttemptWidget story={latest.story} />}
          {tab === 'operators' && <BoardWidget attempts={attempts} />}
          {tab === 'engineers' && <StreamWidget events={latest.events} />}
        </div>
        <Hud position="bottom">Same API as the game · /api</Hud>
      </div>
    </section>
  );
}

function AttemptWidget({ story }: { story: Story | null }) {
  if (!story?.steps.length) return <p className="aud-empty">The latest attempt shows here once one exists.</p>;
  const steps = story.steps.slice(-6);
  return (
    <ol className="w-steps">
      {steps.map((s) => (
        <li key={s.key} className={`w-step m-${s.machine}${s.trip ? ' is-trip' : ''}`}>
          <Machine m={s.machine} />
          <code>{s.cmd}</code>
          <span className="w-exit">{s.result ? `exit ${s.result.exitCode}` : '...'}</span>
        </li>
      ))}
    </ol>
  );
}

function BoardWidget({ attempts }: { attempts: AttemptSummary[] | null }) {
  if (!attempts?.length) return <p className="aud-empty">No attempts yet. The first one appears here within seconds.</p>;
  return (
    <table className="w-table">
      <thead>
        <tr><th scope="col">Who</th><th scope="col">Via</th><th scope="col">Outcome</th><th scope="col">When</th></tr>
      </thead>
      <tbody>
        {attempts.slice(0, 7).map((a) => (
          <tr key={a.id}>
            <td>{a.nickname}</td>
            <td>{CHANNEL_LABEL[a.channel]}</td>
            <td className={`o-${a.outcome === 'claimed' || a.outcome === 'running' ? a.outcome : 'done'}`}>{publicOutcome(a)}</td>
            <td className="num">{ago(a.createdAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function StreamWidget({ events }: { events: FgEvent[] }) {
  if (!events.length) return <p className="aud-empty">Events stream here as JSON once an attempt runs.</p>;
  return (
    <pre className="w-stream">
      {events.slice(-9).map((e, i) => {
        const data = JSON.stringify(e.data);
        return (
          <span key={i} className={`k-${e.kind}`}>
            <i>{clock(e.ts)}</i> <b>{e.kind.padEnd(7)}</b> <em>{e.machine.padEnd(4)}</em> {data.length > 64 ? `${data.slice(0, 61)}...` : data}
            {'\n'}
          </span>
        );
      })}
    </pre>
  );
}
