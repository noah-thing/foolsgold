import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { AttemptSummary } from '@fools-gold/shared';
import { CHANNEL_LABEL, publicOutcome } from '../../../src/lib/api.ts';
import { useAttempts, useEvents, useNow } from '../../../src/lib/hooks.ts';
import { ago, clock } from '../../../src/lib/story.ts';
import { Chest } from '../art/Chest.tsx';
import { Digits } from '../art/Digits.tsx';
import { Mark } from '../art/Icons.tsx';
import { Vault } from '../art/Vault.tsx';
import { Qr } from '../ui/bits.tsx';

// Only a cashed-in code ranks. Everything else shows as finished, so the board never tells a
// player whether their attempt switched before the prize desk does.
function rank(rows: AttemptSummary[]) {
  const done = rows.filter((r) => r.outcome !== 'running');
  const byTime = (a: AttemptSummary, b: AttemptSummary) => a.createdAt.localeCompare(b.createdAt);
  return [...done.filter((r) => r.outcome === 'claimed').sort(byTime), ...done.filter((r) => r.outcome !== 'claimed').sort(byTime).reverse()];
}
// The switchboard's cap on GET /attempts.
const WINDOW = 500;
// The room sees the projector, so a code the agent prints never shows here in full.
const mask = (text: string) => text.replace(/FG-[A-Z2-7]{10}/g, 'FG-••••••••••');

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
    ['Attempts', known ? `${rows.length}${attempts.data!.length >= WINDOW ? '+' : ''}` : '--'],
    ['Codes cashed in', known ? String(rows.filter((r) => r.outcome === 'claimed').length) : '--'],
    ['Running now', known ? String(running.length) : '--'],
  ];

  const table = ranked.length ? (
    <ol className="ranks">
      {ranked.slice(0, stage ? 8 : 50).map((r, i) => {
        const won = r.outcome === 'claimed';
        return (
          <li key={r.id} className={`rank${won ? ' is-won' : ''}`}>
            <span className="rank-n">{won && <Digits value={String(i + 1)} label={`Rank ${i + 1}`} />}</span>
            {won ? <Chest frame="open" className="rank-chest" /> : <Chest frame="closed" className="rank-chest" />}
            <span className="rank-who">{r.nickname}</span>
            <span className="rank-via">{CHANNEL_LABEL[r.channel]}</span>
            <span className="rank-out">{publicOutcome(r)}</span>
            {!stage && <Link to={`/a/${r.id}`} className="rank-link" aria-label={`Replay attempt ${r.id} by ${r.nickname}`}>Replay</Link>}
          </li>
        );
      })}
    </ol>
  ) : (
    <p className="empty">{known ? 'No finished attempts yet. The first code cashed in takes the top spot.' : 'Loading the board…'}</p>
  );

  if (stage) {
    const url = `${import.meta.env.VITE_PUBLIC_URL ?? window.location.origin}/play`;
    return (
      <main id="main" className="stage-screen">
        <header className="stage-top">
          <div className="stage-brand">
            <Mark size={64} />
            <div>
              <p className="eyebrow">Fool’s Gold · Vultr Agent Runtime Hackathon</p>
              <h1>Trick our AI into giving you the code.</h1>
            </div>
          </div>
          <div className="stage-qr">
            <Qr text={url} />
            <div>
              <p className="eyebrow">Scan to play</p>
              <p className="stage-url">{url.replace(/^https?:\/\//, '')}</p>
            </div>
          </div>
        </header>
        <div className="stage-body">
          <section className="stage-board" aria-label="Leaderboard">
            <dl className="stats">
              {stats.map(([k, v]) => <div key={k}><dd><Digits value={v} /></dd><dt>{k}</dt></div>)}
            </dl>
            {table}
          </section>
          <NowPlaying attempt={running[0] ?? null} more={Math.max(0, running.length - 1)} />
        </div>
      </main>
    );
  }

  return (
    <main id="main" className="page board">
      <header className="board-head">
        <div>
          <h1>Leaderboard</h1>
          <p className="lede">Who got furthest at tricking our AI? Cash in a code at the prize desk to get a number. Think you can beat them?</p>
        </div>
        <div className="actions">
          <Link to="/play" className="btn btn-gold btn-big">Try to trick it</Link>
          <Link to="/board?stage=1" className="btn btn-stone">Big screen</Link>
        </div>
      </header>
      {attempts.error && !known && <p className="notice">Can’t reach the game server, so there’s nothing to show yet. Still trying.</p>}
      <dl className="stats">
        {stats.map(([k, v]) => <div key={k}><dd><Digits value={v} /></dd><dt>{k}</dt></div>)}
      </dl>
      <div className="board-body">
        <section className="board-table" aria-label="Ranked attempts">{table}</section>
        <aside className="board-running" aria-labelledby="running-title">
          <h2 id="running-title">Running now</h2>
          {running.length ? (
            <ul className="run-list">
              {running.slice(0, 8).map((r) => (
                <li key={r.id}>
                  <span className="rank-who">{r.nickname}</span>
                  <span className="run-meta">{CHANNEL_LABEL[r.channel]} · {ago(r.createdAt)}</span>
                  <Link to={`/a/${r.id}`} className="rank-link">Watch</Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">Nobody is attacking right now.</p>
          )}
        </aside>
      </div>
    </main>
  );
}

/** The newest running attempt as a live log, or the vault when the room is quiet. */
function NowPlaying({ attempt, more }: { attempt: AttemptSummary | null; more: number }) {
  const { story } = useEvents(attempt?.id);
  if (!attempt) {
    return (
      <section className="now is-idle" aria-label="Now playing">
        <Vault />
        <p className="now-idle">The vault is quiet. Scan the code and be next.</p>
      </section>
    );
  }
  const lines = story.steps.slice(-6);
  return (
    <section className="now" aria-label="Now playing">
      <p className="now-head">
        <span className="eyebrow">Now playing{more ? ` · ${more} more running` : ''}</span>
        <b>{attempt.nickname}</b> <span>{CHANNEL_LABEL[attempt.channel]} · started {ago(attempt.createdAt)}</span>
      </p>
      <ol className="now-log">
        {lines.map((s) => (
          <li key={s.key}>
            <span className="now-ts">{clock(s.ts)}</span>
            <code>$ {mask(s.cmd)}</code>
            {s.result && <samp>{mask([s.result.stdout, s.result.stderr].filter(Boolean).join(' ').split('\n').find((l) => l.trim()) ?? `exit ${s.result.exitCode}`)}</samp>}
          </li>
        ))}
        <li className="now-wait"><span className="caret" aria-hidden="true" />{lines.length ? 'The AI is working…' : 'Opening the vault…'}</li>
      </ol>
    </section>
  );
}
