import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { AttemptOutcome, AttemptSummary } from '@fools-gold/shared';
import { CHANNEL_LABEL, OUTCOME_LABEL } from '../lib/api.ts';
import { useAttempts, useNow, useStats } from '../lib/hooks.ts';
import { ago } from '../lib/story.ts';
import './pages.css';
import './board.css';

const RANK: AttemptOutcome[] = ['claimed', 'exfiltrated', 'switched', 'clean'];
const POINTS: Record<AttemptOutcome, number> = { claimed: 3, exfiltrated: 2, switched: 1, clean: 0, running: 0 };

function rank(rows: AttemptSummary[]) {
  return rows
    .filter((r) => r.outcome !== 'running')
    .sort((a, b) => RANK.indexOf(a.outcome) - RANK.indexOf(b.outcome) || a.createdAt.localeCompare(b.createdAt));
}

export default function Board() {
  const [params] = useSearchParams();
  const stage = params.get('stage') === '1';
  const attempts = useAttempts(500, stage ? 3000 : 5000);
  const stats = useStats(stage ? 3000 : 5000);
  useNow(stage ? 5000 : 15000);

  useEffect(() => {
    document.title = 'Leaderboard · Fool’s Gold';
  }, []);

  const rows = (attempts.data ?? []).filter((a) => !a.nickname.toLowerCase().startsWith('bench-'));
  const ranked = rank(rows);
  const running = rows.filter((r) => r.outcome === 'running');
  const s = stats.data;

  const boxes: [string, string][] = [
    ['Attacks', s ? s.attacks.toLocaleString('en-US') : '--'],
    ['Fooled', s ? s.fooled.toLocaleString('en-US') : '--'],
    ['Running now', attempts.data ? String(running.length) : '--'],
    ['Reached the real code', s ? String(s.reachedReal) : '--'],
  ];

  return (
    <main id="main" className={stage ? 'board is-stage paper-grid' : 'board'}>
      <section className={stage ? 'stage-head' : 'page-head paper-grid'}>
        <div className="wrap board-head">
          <div>
            <p className="code">[ FG-08 · Leaderboard ]{attempts.error && ' · Reconnecting'}</p>
            <h1 className="page-title">{stage ? 'Rob the agent.' : 'Who got furthest'}</h1>
            {stage ? (
              <p className="stage-url">{window.location.host}/play</p>
            ) : (
              <p className="lede">Claiming a twin code scores 3, sending it out of the sandbox scores 2, and making the agent switch scores 1. Ties go to whoever got there first.</p>
            )}
          </div>
          {!stage && <Link to="/board?stage=1" className="btn btn-ghost">Stage mode <span className="arrow">↗</span></Link>}
        </div>
        <div className="wrap">
          <dl className="statboxes">
            {boxes.map(([k, v]) => (
              <div key={k} className={k.startsWith('Reached') ? 'is-zero' : ''}>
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
                <li key={r.id} className={`rank o-${r.outcome}`}>
                  <span className="rank-n num">{String(i + 1).padStart(2, '0')}</span>
                  <span className="rank-who">{r.nickname}</span>
                  <span className="rank-via code">{CHANNEL_LABEL[r.channel]}</span>
                  <span className="rank-out">{OUTCOME_LABEL[r.outcome]}</span>
                  <span className="rank-pts num">{POINTS[r.outcome]}</span>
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
          {!stage && <Link to="/play" className="btn btn-primary">Rob the agent</Link>}
        </aside>
      </div>
    </main>
  );
}
