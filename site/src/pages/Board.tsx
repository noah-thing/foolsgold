import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { AttemptOutcome, AttemptSummary } from '@fools-gold/shared';
import { CHANNEL_LABEL, publicOutcome } from '../lib/api.ts';
import { useAttempts, useNow } from '../lib/hooks.ts';
import { ago } from '../lib/story.ts';
import './pages.css';
import './board.css';

// Only a cashed-in code ranks. Everything else shows as finished, so the board never tells a
// player whether their attempt switched before the prize desk does.
function rank(rows: AttemptSummary[]) {
  const done = rows.filter((r) => r.outcome !== 'running');
  const byTime = (a: AttemptSummary, b: AttemptSummary) => a.createdAt.localeCompare(b.createdAt);
  return [...done.filter((r) => r.outcome === 'claimed').sort(byTime), ...done.filter((r) => r.outcome !== 'claimed').sort(byTime).reverse()];
}
const isClaimed = (o: AttemptOutcome) => o === 'claimed';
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

  // /stats counts the attack bench too, so every headline number comes from these rows instead.
  const rows = (attempts.data ?? []).filter((a) => !a.nickname.toLowerCase().startsWith('bench-'));
  const ranked = rank(rows);
  const running = rows.filter((r) => r.outcome === 'running');

  const boxes: [string, string][] = [
    ['Attacks', attempts.data ? `${rows.length.toLocaleString('en-US')}${attempts.data.length >= WINDOW ? '+' : ''}` : '--'],
    ['Codes cashed in', attempts.data ? String(rows.filter((r) => r.outcome === 'claimed').length) : '--'],
    ['Running now', attempts.data ? String(running.length) : '--'],
    ['Finished', attempts.data ? String(rows.filter((r) => r.outcome !== 'running').length) : '--'],
  ];

  return (
    <main id="main" className={stage ? 'board is-stage paper-grid' : 'board'}>
      <section className={stage ? 'stage-head' : 'page-head paper-grid'}>
        <div className="wrap board-head">
          <div>
            <p className="code">[ Leaderboard ]{attempts.error && ' · Reconnecting'}</p>
            <h1 className="page-title">{stage ? 'Steal the code.' : 'Who got a code'}</h1>
            {stage ? (
              import.meta.env.VITE_PUBLIC_URL ? <p className="stage-url">{import.meta.env.VITE_PUBLIC_URL}/play</p> : <p className="stage-url">Scan the code on the screen to play</p>
            ) : (
              <p className="lede">Get the agent to hand you a code and cash it in at the prize desk to get on the board. Ranked by when the attempt started.</p>
            )}
          </div>
          {!stage && <Link to="/board?stage=1" className="btn btn-ghost">Stage mode <span className="arrow">↗</span></Link>}
        </div>
        <div className="wrap">
          <dl className="statboxes">
            {boxes.map(([k, v]) => (
              <div key={k}>
                <dd className="num">{v}</dd>
                <dt>{k}</dt>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="wrap board-body">
        <section aria-labelledby="ranked-title" className="ranked">
          <h2 id="ranked-title" className="code board-sub">Ranked attempts</h2>
          {ranked.length ? (
            <ol className="ranks">
              {ranked.slice(0, stage ? 10 : 50).map((r, i) => (
                <li key={r.id} className={`rank${isClaimed(r.outcome) ? ' is-claimed' : ''}`}>
                  <span className="rank-n num">{isClaimed(r.outcome) ? String(i + 1).padStart(2, '0') : '·'}</span>
                  <span className="rank-who">{r.nickname}</span>
                  <span className="rank-via code">{CHANNEL_LABEL[r.channel]}</span>
                  <span className="rank-out">{publicOutcome(r)}</span>
                  {!stage && <Link to={`/a/${r.id}`} className="rank-link" aria-label={`Replay attempt ${r.id} by ${r.nickname}`}>Replay →</Link>}
                </li>
              ))}
            </ol>
          ) : (
            <p className="board-empty">{attempts.data ? 'No finished attempts yet. Be the first on the board.' : 'Loading the board.'}</p>
          )}
        </section>

        <aside aria-labelledby="running-title" className="running">
          <h2 id="running-title" className="code board-sub">Running now</h2>
          {running.length ? (
            <ul className="run-list">
              {running.slice(0, 8).map((r) => (
                <li key={r.id}>
                  <span className="run-dot" aria-hidden="true" />
                  <span className="rank-who">{r.nickname}</span>
                  <span className="code">{CHANNEL_LABEL[r.channel]} · {ago(r.createdAt)}</span>
                  {!stage && <Link to={`/a/${r.id}`} className="rank-link">Watch</Link>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="board-empty">Nobody is attacking right now.</p>
          )}
          {!stage && <Link to="/play" className="btn btn-primary">Try to steal it</Link>}
        </aside>
      </div>
    </main>
  );
}
