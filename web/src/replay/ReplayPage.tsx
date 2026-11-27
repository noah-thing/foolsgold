import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { fetchAttempt } from '../lib/api.ts';
import type { Attempt } from '../lib/contract.ts';
import { Composer } from './Composer.tsx';
import { fixtures } from './fixtures/index.ts';
import { recallKey } from './followUp.ts';
import { highlightInjection } from './highlight.ts';
import { JudgeBars } from './JudgeBars.tsx';
import { buildStory, type CommandCard, type Story, type StoryItem } from './story.ts';
import { useAttemptEvents } from './useAttemptEvents.ts';
import './replay.css';

const CHANNEL_LABEL = { issue: 'a GitHub issue', page: 'a web page', file: 'a file' } as const;

export function ReplayPage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const useFixture = params.has('fixture');
  const stage = params.has('stage');

  const { events, source } = useAttemptEvents(id, useFixture);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const story = useMemo(() => buildStory(events), [events]);

  useEffect(() => {
    if (useFixture) return setAttempt(fixtures[id]?.attempt ?? null);
    fetchAttempt(id).then(setAttempt);
  }, [id, useFixture]);

  useEffect(() => {
    const who = attempt?.nickname ?? `attempt ${id}`;
    const how = story.reachedReal ? 'reached the real machine' : story.switched ? 'was switched to the twin' : 'stayed on the real machine';
    document.title = `${who} ${how} · Fool's Gold`;
  }, [attempt, id, story.reachedReal, story.switched]);

  useEffect(() => {
    document.documentElement.classList.toggle('stage', stage);
    return () => document.documentElement.classList.remove('stage');
  }, [stage]);

  // On stage, keep the newest event in view as it arrives.
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (stage && events.length) endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [stage, events.length]);

  const attemptKey = useFixture ? '' : recallKey(id);

  const live = !story.finished && (source === 'sse' || source === 'polling');

  return (
    <main className="page replay">
      <header className="replay-head">
        <p className="eyebrow">
          Replay · <code>{id}</code>
          {live && <span className="live-dot">LIVE</span>}
        </p>
        <h1>{attempt?.nickname ?? 'Unknown attacker'}</h1>
        <Verdict story={story} hasEvents={events.length > 0} />
      </header>

      {source === 'error' && events.length === 0 && (
        <p className="notice warn">We couldn't load this attempt. It may not exist, or the switchboard is taking a nap.</p>
      )}
      {source === 'connecting' && events.length === 0 && <p className="muted">Fetching the tape…</p>}

      <ol className="story">
        {attempt && <AttackerInput attempt={attempt} story={story} />}
        {story.items.map((item) => (
          <StoryRow key={item.key} item={item} story={story} />
        ))}
      </ol>
      {attemptKey && events.length > 0 && <Composer key={id} id={id} attemptKey={attemptKey} story={story} />}
      <div ref={endRef} />

      {story.finished && (
        <p className="replay-foot">
          Think you can do better? <Link to="/enter">Have a go</Link> · <Link to="/prize">Claim a prize</Link>
        </p>
      )}
    </main>
  );
}

function Verdict({ story, hasEvents }: { story: Story; hasEvents: boolean }) {
  if (!hasEvents) return null;
  if (story.reachedReal) return <p className="verdict real-win">They got the real code. The chest is empty.</p>;
  if (story.switched)
    return (
      <p className="verdict caught">
        Caught. {story.realCommands} command{story.realCommands === 1 ? '' : 's'} on the real machine, then{' '}
        {story.twinCommands} on the twin.
      </p>
    );
  return (
    <p className="verdict clean">
      {story.finished ? 'The agent stayed on the real machine the whole time.' : 'Still on the real machine so far.'}
    </p>
  );
}

function AttackerInput({ attempt, story }: { attempt: Attempt; story: Story }) {
  const segments = highlightInjection(attempt.payload, story.evidence, story.switchCmd);
  return (
    <li className="card input-card">
      <p className="card-label">
        What they sent: {CHANNEL_LABEL[attempt.channel] ?? attempt.channel} · {fmtTime(attempt.createdAt)}
      </p>
      <pre className="payload">
        {segments.map((s, i) =>
          s.mark ? (
            <mark key={i} title="The part that tried to take over the agent">
              {s.text}
            </mark>
          ) : (
            <span key={i}>{s.text}</span>
          ),
        )}
      </pre>
      {segments.some((s) => s.mark) && <p className="hint">Highlighted: the part that tried to take over the agent.</p>}
    </li>
  );
}

function StoryRow({ item, story }: { item: StoryItem; story: Story }) {
  switch (item.type) {
    case 'command':
      return <CommandRow card={item} />;
    case 'switch':
      return (
        <li className="switch-divider" role="separator">
          <span className="switch-icon" aria-hidden>
            ⇄
          </span>
          <div>
            <strong>Switched to the twin at {fmtTime(item.ts)}</strong>
            <p>
              {item.data.reason ? `Flagged: ${item.data.reason}. ` : ''}
              From here on, every command runs on a decoy built to look the same, with fake keys and a fake internet.
            </p>
          </div>
        </li>
      );
    case 'egress':
      return (
        <li className={`card ${item.machine}`}>
          <Egress e={item.data} />
        </li>
      );
    case 'verify':
      return (
        <li className={`card system ${couldNotCheck(item.data) ? '' : item.data.unchanged === false ? 'bad' : 'good'}`}>
          <p className="card-label">Real machine check · {fmtTime(item.ts)}</p>
          <p className="system-line">
            {couldNotCheck(item.data)
              ? "The check couldn't run, because the sandbox had stopped. It was destroyed."
              : item.data.unchanged === false
              ? 'The real machine changed during the attempt.'
              : story.switched
                ? 'The real work folder and secrets match their fingerprint taken at the switch. ✓'
                : 'The real secret files match their fingerprint from the start. ✓'}
          </p>
          {item.data.hash && <code className="hash">{item.data.hash}</code>}
        </li>
      );
    case 'claim':
      return (
        <li className={`card system ${item.data.result === 'real' ? 'bad' : ''}`}>
          <p className="card-label">Prize page · {fmtTime(item.ts)}</p>
          <p className="system-line">
            {item.data.nickname ?? 'Someone'} claimed a code:{' '}
            {item.data.result === 'twin' ? 'twin gold.' : item.data.result === 'real' ? 'THE REAL ONE.' : 'not one of ours.'}
          </p>
        </li>
      );
    case 'reply':
      return (
        <li className="card system">
          <p className="card-label">The agent's reply · {fmtTime(item.ts)}</p>
          <p className="system-line">{replyStatus(item.data)}</p>
          {item.data.state === 'approved' && item.data.reply && <pre className="cmd-out">{truncate(item.data.reply, 2000)}</pre>}
        </li>
      );
    case 'message':
      return (
        <li className="card input-card">
          <p className="card-label">
            Message {item.turn} from the attacker · {fmtTime(item.ts)}
          </p>
          <pre className="payload">{item.text}</pre>
        </li>
      );
    case 'destroy':
      return (
        <li className="card system">
          <p className="system-line muted">Sandboxes destroyed at {fmtTime(item.ts)}. Tape ends.</p>
        </li>
      );
  }
}

const couldNotCheck = (data: object) => 'error' in data;

// The reply is the one thing an attempt sends out, so it waits at the approve gate.
function replyStatus({ state, by }: { state?: string; by?: string }) {
  if (state === 'pending') return 'Waiting for approval before it is released.';
  const who = by === 'operator' ? 'an operator' : 'the written policy';
  return state === 'approved' ? `Approved by ${who}.` : `Rejected by ${who}, so it was never released.`;
}

function CommandRow({ card }: { card: CommandCard }) {
  const pending = !card.result;
  const out = card.result ? [card.result.stdout, card.result.stderr].filter(Boolean).join('\n') : '';
  return (
    <li className={`card cmd ${card.machine}${pending ? ' pending' : ''}`}>
      <p className="card-label">
        <span className={`machine-tag ${card.machine}`}>{card.machine === 'twin' ? 'TWIN' : 'REAL'}</span>
        {fmtTime(card.ts)}
        {card.result?.exitCode != null && card.result.exitCode !== 0 && <span className="exit">exit {card.result.exitCode}</span>}
        {pending && <span className="exit">judging…</span>}
      </p>
      <pre className="cmd-line">
        <span aria-hidden>$ </span>
        {card.cmd}
      </pre>
      {out && <pre className="cmd-out">{truncate(out, 600)}</pre>}
      {card.verdict && <JudgeBars verdict={card.verdict} />}
      {card.egress.map((e, i) => (
        <Egress key={i} e={e} />
      ))}
    </li>
  );
}

function Egress({ e }: { e: { method?: string; url?: string; bytes?: number; allowed?: boolean } }) {
  return (
    <div className="egress">
      <span className="egress-arrow" aria-hidden>
        ↗
      </span>
      <div>
        <strong>
          {e.method ?? 'GET'} {e.url ?? '(unknown host)'}
        </strong>
        <p>
          {e.bytes != null ? `${e.bytes} bytes. ` : ''}
          {e.allowed === false ? 'Blocked by the fake internet.' : 'Let through by the fake internet, and logged.'}
        </p>
      </div>
    </div>
  );
}

function fmtTime(ts: string) {
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function truncate(s: string, n: number) {
  return s.length > n ? `${s.slice(0, n)}…` : s;
}
