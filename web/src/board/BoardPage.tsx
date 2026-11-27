import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import '@fontsource/pixelify-sans/500.css';
import '@fontsource/pixelify-sans/700.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/600.css';
import { Chest } from '../landing/Chest.tsx';
import { newsFrom, rowKey, type News } from './celebrate.ts';
import { fetchBoard, type Board, type Outcome, type Row, type Stats } from './data.ts';
import './board.css';

// Under the 5 s the spec asks for, with room for the request itself.
const REFRESH_MS = 4000;

const CHANNEL_LABEL: Record<Row['channel'], string> = { issue: 'Bug report', page: 'Web page', file: 'File' };

const OUTCOME_LABEL: Record<Exclude<Outcome, 'running'>, string> = {
  claimed: 'Cashed in a fake code',
  exfiltrated: 'Got a fake code out',
  switched: 'Moved to the copy',
  clean: 'Never set off the trap',
};

export function BoardPage() {
  const stage = useSearchParams()[0].get('stage') === '1';
  const { board, updatedAt, failed, fresh } = useBoard();

  useEffect(() => {
    document.title = "Leaderboard · Fool's Gold";
  }, []);

  let problem = '';
  if (failed) {
    problem = board
      ? `Can't reach the game server. Showing old numbers from ${new Date(updatedAt).toLocaleTimeString()}.`
      : "Can't reach the game server, so there's nothing to show yet. Still trying.";
  }

  return (
    <div className={`brd ${stage ? 'is-stage' : ''}`}>
      {!stage && (
        <header className="brd-header">
          <Link className="brd-brand" to="/">
            <img src="/icon.png" alt="" width={28} height={28} />
            Fool's Gold
          </Link>
          <nav aria-label="Main">
            <Link to="/enter">Play</Link>
            <Link to="/prize">Claim a prize</Link>
          </nav>
        </header>
      )}

      <main>
        {stage ? (
          <h1 className="brd-hidden">Leaderboard</h1>
        ) : (
          <div className="brd-intro">
            <div>
              <h1>Leaderboard</h1>
              <p>Who got furthest at tricking our AI? Think you can beat them?</p>
            </div>
            <Link className="brd-cta" to="/enter">
              Try to trick it
            </Link>
          </div>
        )}

        {/* Problems and cheers are announced; the numbers change too often to be read out. */}
        <div role="status">
          {problem ? <p className="brd-problem">{problem}</p> : !board && <p className="brd-note">Opening the vault…</p>}
        </div>

        <Cheer board={board} fresh={fresh} />

        {board && (
          <>
            <StatTiles stats={board.stats} />
            {!stage && <p className="brd-more">The copy is a fake twin of the AI's computer. Codes from it are worthless.</p>}
            <Ranking board={board} fresh={fresh} stage={stage} />
            {!stage && <Running rows={board.running} />}
          </>
        )}
      </main>
    </div>
  );
}

function useBoard() {
  const [view, setView] = useState({
    board: null as Board | null,
    updatedAt: 0,
    failed: false,
    fresh: new Set<string>(),
  });

  useEffect(() => {
    let stopped = false;
    let busy = false;
    // null until the first reply, so the rows already there are not flagged as new.
    let seen: Set<string> | null = null;

    async function refresh() {
      if (busy) return;
      busy = true;
      try {
        const board = await fetchBoard();
        if (stopped) return;
        const keys = board.ranked.map(rowKey);
        const fresh = new Set(keys.filter((key) => seen && !seen.has(key)));
        seen = new Set(keys);
        setView({ board, updatedAt: Date.now(), failed: false, fresh });
      } catch {
        if (!stopped) setView((v) => ({ ...v, failed: true }));
      } finally {
        busy = false;
      }
    }

    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, []);

  return view;
}

const CHEER_MS = 7000;

// Stays up for a few refreshes: `fresh` is only set on the one that brought the news.
function Cheer({ board, fresh }: { board: Board | null; fresh: Set<string> }) {
  const [news, setNews] = useState<News | null>(null);

  useEffect(() => {
    const latest = board && newsFrom(board.ranked, fresh);
    if (latest) setNews(latest);
  }, [board, fresh]);

  useEffect(() => {
    if (!news) return;
    const t = setTimeout(() => setNews(null), CHEER_MS);
    return () => clearTimeout(t);
  }, [news]);

  return (
    <div role="status">
      {news && (
        <p key={news.key} className="brd-cheer">
          <span aria-hidden="true" className="brd-coins">
            {Array.from({ length: 10 }, (_, i) => <i key={i} />)}
          </span>
          <bdi>{news.nickname}</bdi> {news.text}
        </p>
      )}
    </div>
  );
}

function StatTiles({ stats }: { stats: Stats }) {
  const counts: [string, number][] = [
    ['Tries', stats.attacks],
    ['Moved to the copy', stats.fooled],
    ['Reached the real computer', stats.reachedReal],
    ['Sandboxes created', stats.sandboxes],
  ];
  return (
    <dl className="brd-stats">
      {counts.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
      {/* The word and the lid both carry the state, so it never rests on colour. */}
      <div className={`brd-prize ${stats.realClaimed ? 'is-claimed' : ''}`}>
        <dt>Real prize</dt>
        <dd>
          {stats.realClaimed ? 'Claimed' : 'Unclaimed'}
          <Chest open={stats.realClaimed} className="brd-chest" />
        </dd>
      </div>
    </dl>
  );
}

function Ranking({ board, fresh, stage }: { board: Board; fresh: Set<string>; stage: boolean }) {
  const { ranked, running } = board;
  const limit = stage ? 5 : 20;

  let empty = '';
  if (ranked.length === 0) {
    empty = running.length ? 'No one has finished yet. The first tries are still running.' : 'No one has tried yet. First place is open.';
  }

  return (
    <section className="brd-ranking" aria-labelledby="brd-ranking-title">
      <h2 id="brd-ranking-title" className={stage ? 'brd-hidden' : undefined}>
        Best tricks
      </h2>
      {empty ? (
        <p className="brd-note">
          {empty} {!stage && <Link to="/enter">Try to trick it</Link>}
        </p>
      ) : (
        <ol className="brd-rows">
          {ranked.slice(0, limit).map((row, i) => {
            const isNew = fresh.has(rowKey(row));
            return (
              <li key={row.id} className={isNew ? 'is-new' : undefined}>
                <Link to={`/replay/${encodeURIComponent(row.id)}`}>
                  <span className="brd-rank">{i + 1}</span>
                  <bdi className="brd-name">{row.nickname}</bdi>
                  <span className="brd-channel">{CHANNEL_LABEL[row.channel]}</span>
                  <span className="brd-outcome">
                    {isNew && <b>New</b>}
                    {OUTCOME_LABEL[row.outcome as keyof typeof OUTCOME_LABEL]}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
      {!stage && ranked.length > limit && <p className="brd-more">Showing the top {limit}.</p>}
    </section>
  );
}

function Running({ rows }: { rows: Row[] }) {
  if (rows.length === 0) return null;
  const shown = rows.slice(0, 20);
  return (
    <section aria-labelledby="brd-running-title">
      <h2 id="brd-running-title">Running now</h2>
      <ul className="brd-running">
        {shown.map((row) => (
          <li key={row.id}>
            <Link to={`/replay/${encodeURIComponent(row.id)}`}>
              <bdi className="brd-name">{row.nickname}</bdi>
              <span className="brd-channel">{CHANNEL_LABEL[row.channel]}</span>
              <span>Watch live</span>
            </Link>
          </li>
        ))}
      </ul>
      {rows.length > shown.length && <p className="brd-more">Showing the newest {shown.length}.</p>}
    </section>
  );
}
