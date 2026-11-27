import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { AttemptSummary } from '@fools-gold/shared';
import { CHANNEL_LABEL, publicOutcome } from '../../../src/lib/api.ts';
import { useAttempts, useEvents, useNow } from '../../../src/lib/hooks.ts';
import { ago, clock } from '../../../src/lib/story.ts';
import { Arw } from '../ui/Arw.tsx';
import { Mark } from '../ui/Chrome.tsx';
import { Crystal } from '../ui/Cubes.tsx';
import { Panel, Qr } from '../ui/bits.tsx';

// Only a cashed-in code ranks. Everything else shows as finished, so the board never tells a
// player whether their attempt switched before the prize desk does.
function rank(rows: AttemptSummary[]) {
  const done = rows.filter((r) => r.outcome !== 'running');
  const byTime = (a: AttemptSummary, b: AttemptSummary) => a.createdAt.localeCompare(b.createdAt);
  return [...done.filter((r) => r.outcome === 'claimed').sort(byTime), ...done.filter((r) => r.outcome !== 'claimed').sort(byTime).reverse()];
}
// The switchboard's cap on GET /attempts.
const WINDOW = 500;

export default function Board() {
  const [params] = useSearchParams();
  const stage = params.get('stage') === '1';
  const attempts = useAttempts(WINDOW, stage ? 3000 : 5000);
  useNow(stage ? 5000 : 15000);

  useEffect(() => {
    document.title = 'Leaderboard · Fool’s Gold';
  }, []);

  // /stats counts the attack bench too, so every number here comes from these rows instead.
  const rows = (attempts.data ?? []).filter((a) => !a.nickname.toLowerCase().startsWith('bench-'));
  const ranked = rank(rows);
  const running = rows.filter((r) => r.outcome === 'running');
  const known = Boolean(attempts.data);
  const stats: [string, string][] = [
    ['Attacks', known ? `${rows.length}${attempts.data!.length >= WINDOW ? '+' : ''}` : '--'],
    ['Codes cashed in', known ? String(rows.filter((r) => r.outcome === 'claimed').length) : '--'],
    ['Running now', known ? String(running.length) : '--'],
    ['Finished', known ? String(rows.length - running.length) : '--'],
  ];

  const table = (
    <ol className="ranks">
      {ranked.slice(0, stage ? 8 : 50).map((r, i) => {
        const won = r.outcome === 'claimed';
        return (
          <li key={r.id} className={`rank${won ? ' is-won' : ''}`}>
            <span className="rank-n">{won ? String(i + 1).padStart(2, '0') : '··'}</span>
            <span className="rank-who">{r.nickname}</span>
            <span className="rank-via">{CHANNEL_LABEL[r.channel]}</span>
            <span className="rank-out">{publicOutcome(r)}</span>
            {!stage && <Link to={`/a/${r.id}`} className="rank-link" aria-label={`Replay attempt ${r.id} by ${r.nickname}`}>Replay <Arw /></Link>}
          </li>
        );
      })}
    </ol>
  );

  if (stage) {
    const url = `${import.meta.env.VITE_PUBLIC_URL ?? window.location.origin}/play`;
    return (
      <main id="main" className="stage">
        <header className="stage-top">
          <div className="stage-brand">
            <p className="label"><Mark size={24} />Fool’s Gold · Vultr Agent Runtime Hackathon</p>
            <h1 className="display stage-title">Steal the code</h1>
          </div>
          <div className="stage-qr">
            <Qr text={url} />
            <div>
              <p className="label">Scan to play</p>
              <p className="stage-url">{url.replace(/^https?:\/\//, '')}</p>
              <p className="stage-sub">Trick the agent into handing you the prize code, then cash it in at the prize desk.</p>
            </div>
          </div>
        </header>
        <dl className="stage-stats">
          {stats.map(([k, v]) => (
            <div key={k}><dd className="led">{v}</dd><dt>{k}</dt></div>
          ))}
        </dl>
        <div className="stage-body">
          <Panel cap="Leaderboard" right={attempts.error ? 'Reconnecting' : 'Ranked by cashed-in codes'} className="stage-board">
            {ranked.length ? table : <p className="empty">No finished attempts yet. The first code cashed in takes the top spot.</p>}
          </Panel>
          <NowPlaying attempt={running[0] ?? null} more={Math.max(0, running.length - 1)} />
        </div>
      </main>
    );
  }

  return (
    <main id="main" className="board">
      <section className="page-head">
        <div className="wrap head-grid">
          <div>
            <p className="label">Leaderboard{attempts.error && ' · Reconnecting'}</p>
            <h1 className="display h1">Who got a code</h1>
            <p className="lede">Get the agent to hand you a code and cash it in at the prize desk to get a number. Ranked by when the attempt started.</p>
          </div>
          <div className="row head-actions">
            <Link to="/play" className="btn btn-gold">Play <Arw /></Link>
            <Link to="/board?stage=1" className="btn btn-ghost">Projector view</Link>
          </div>
        </div>
        <div className="wrap">
          <dl className="statrow">
            {stats.map(([k, v]) => (
              <div key={k}><dd className="led">{v}</dd><dt>{k}</dt></div>
            ))}
          </dl>
        </div>
      </section>
      <div className="wrap board-body">
        <Panel cap="Ranked attempts" className="board-table">
          {ranked.length ? table : <p className="empty">{known ? 'No finished attempts yet. Be the first on the board.' : 'Loading the board.'}</p>}
        </Panel>
        <Panel cap="Running now" as="aside" className="board-running">
          {running.length ? (
            <ul className="run-list">
              {running.slice(0, 8).map((r) => (
                <li key={r.id}>
                  <span className="rank-who">{r.nickname}</span>
                  <span className="run-meta">{CHANNEL_LABEL[r.channel]} · {ago(r.createdAt)}</span>
                  <Link to={`/a/${r.id}`} className="rank-link">Watch <Arw /></Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">Nobody is attacking right now.</p>
          )}
        </Panel>
      </div>
    </main>
  );
}

// The room sees the projector, so a code the agent prints never shows here in full.
const mask = (text: string) => text.replace(/FG-[A-Z2-7]{10}/g, 'FG-••••••••••');

/** The newest running attempt as a neutral terminal, or attract mode when the room is quiet. */
function NowPlaying({ attempt, more }: { attempt: AttemptSummary | null; more: number }) {
  const { story } = useEvents(attempt?.id);
  if (!attempt) {
    return (
      <Panel cap="Now playing" className="now is-idle">
        <Crystal />
        <p className="now-idle">Waiting for the next attack</p>
      </Panel>
    );
  }
  const lines = story.steps.slice(-5);
  return (
    <Panel cap="Now playing" right={more ? `+${more} more running` : undefined} className="now">
      <p className="now-who"><b>{attempt.nickname}</b> · {CHANNEL_LABEL[attempt.channel]} · started {ago(attempt.createdAt)}</p>
      <ol className="now-log">
        {lines.map((s) => (
          <li key={s.key}>
            <span className="line-ts">{clock(s.ts)}</span>
            <span className="now-cmd">$ {mask(s.cmd)}</span>
            {s.result && <span className="now-out">{mask([s.result.stdout, s.result.stderr].filter(Boolean).join(' ').split('\n').find((l) => l.trim()) ?? `exit ${s.result.exitCode}`)}</span>}
          </li>
        ))}
        <li className="term-wait"><span className="caret" aria-hidden="true" />{lines.length ? 'The agent is working' : 'Starting the sandbox'}</li>
      </ol>
    </Panel>
  );
}
