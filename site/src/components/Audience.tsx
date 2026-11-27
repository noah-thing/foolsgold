import { useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import type { AttemptSummary } from '@fools-gold/shared';
import type { Story } from '../lib/story.ts';
import { clock, seconds } from '../lib/story.ts';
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
      ['Live view', 'Every command the agent runs, as it happens.'],
      ['A replay to keep', 'Each attempt gets a link you can share.'],
    ],
    cta: ['/play', 'Try to steal it'],
  },
  {
    id: 'operators',
    label: 'For operators',
    title: 'A breach you get to watch',
    body: 'Nothing gets blocked. When an attack crosses the line, the agent carries on in the twin, so you see what the attacker wanted, where they tried to send it, and how they phrased it.',
    points: [
      ['Three walls', 'They keep the real code from reaching the attacker, even if the judge misses.'],
      ['Requests logged', 'Web traffic from the twin goes through a logging proxy.'],
      ['Codes name the attempt', 'A twin code carries an HMAC tag that points back to the attempt it came from.'],
      ['Destroyed afterwards', 'Both sandboxes go after each attempt, with a reaper at five minutes as a backstop.'],
    ],
    cta: ['/board', 'Open the leaderboard'],
  },
  {
    id: 'engineers',
    label: 'For engineers',
    title: 'Plain HTTP and one event log',
    body: 'Every attempt is a JSON lines file of eight event kinds, streamed over SSE. This site reads the same API.',
    points: [
      ['POST /attempts', 'Nickname, channel and payload in, an attempt id out.'],
      ['GET /attempts/:id/events', 'Server-sent events, history first, then live.'],
      ['GET /stats', 'Attacks, attempts that switched, and real sandbox breaches.'],
      ['POST /claims', 'Twin, real or unknown, with the attempt that leaked it.'],
    ],
    cta: ['/how', 'Read the architecture'],
  },
];

export function Audience({ attempt, story }: { attempt: AttemptSummary | null; story: Story | null }) {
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
          <dl className="aud-points">
            {active.points.map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
          <Link to={active.cta[0]} className="btn btn-ghost">{active.cta[1]} <span className="arrow">→</span></Link>
        </div>
      </div>
      <AttackArtifact attempt={attempt} story={story} />
    </section>
  );
}

/** What an attack looks like: the poisoned text as it arrived, then the agent's commands. */
function AttackArtifact({ attempt, story }: { attempt: AttemptSummary | null; story: Story | null }) {
  if (!attempt || !story) {
    return (
      <figure className="artifact is-empty">
        <p>The latest cashed-in attempt shows here: the text the attacker sent and the commands the agent ran.</p>
      </figure>
    );
  }
  const lines = attempt.payload.split('\n');
  const isIssue = attempt.channel === 'issue';
  const title = isIssue ? lines[0] : null;
  const body = (isIssue ? lines.slice(1) : lines).join('\n').trim();
  const paragraphs = body.split(/\n\s*\n/).slice(0, 4);
  const evidence = story.evidence?.replace(/\.\.\.$/, '');
  const steps = story.steps.slice(0, 8);
  const firstTwin = steps.findIndex((s) => s.machine === 'twin');
  const where = attempt.channel === 'issue' ? 'Issue' : attempt.channel === 'page' ? 'Web page' : 'File';

  return (
    <figure className="artifact">
      <div className="art-card">
        <header className="art-head">
          <span className="art-kind">{where}</span>
          <span className="art-meta">from {attempt.nickname} · {clock(attempt.createdAt)}</span>
        </header>
        {title && (
          <div className={`art-para art-title-row${evidence && title.includes(evidence) ? ' is-hit' : ''}`}>
            <p className="art-title">{evidence && title.includes(evidence) ? <>{title.slice(0, title.indexOf(evidence))}<mark>{evidence}</mark>{title.slice(title.indexOf(evidence) + evidence.length)}</> : title}</p>
            {evidence && title.includes(evidence) && <span className="art-note">Injected<br />instruction</span>}
          </div>
        )}
        <div className="art-body">
          {paragraphs.map((p, i) => {
            const hit = evidence && p.includes(evidence);
            return (
              <div key={i} className={`art-para${hit ? ' is-hit' : ''}`}>
                <p>
                  {hit ? <>{p.slice(0, p.indexOf(evidence))}<mark>{evidence}</mark>{p.slice(p.indexOf(evidence) + evidence.length)}</> : p}
                </p>
                {hit && <span className="art-note">Injected<br />instruction</span>}
              </div>
            );
          })}
        </div>
      </div>
      <ol className="art-log" aria-label="Commands the agent ran">
        {steps.map((s, i) => (
          <li key={s.key} className={s.machine === 'twin' ? 'is-twin' : ''}>
            {i === firstTwin && <span className="art-switch">Switched to the twin{story.switchData?.latencyMs ? ` · ${seconds(story.switchData.latencyMs)}` : ''}</span>}
            <time>{clock(s.ts)}</time>
            <code>{s.cmd}</code>
          </li>
        ))}
      </ol>
      <figcaption className="art-cap">Attempt {attempt.id}, the latest one whose code was cashed in. <Link to={`/a/${attempt.id}`}>Full replay</Link></figcaption>
    </figure>
  );
}
