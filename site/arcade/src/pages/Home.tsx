import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { CHANNEL_LABEL, publicOutcome } from '../../../src/lib/api.ts';
import { CONTAINMENT } from '../../../src/lib/content.ts';
import { useAttempts } from '../../../src/lib/hooks.ts';
import { Arw } from '../ui/Arw.tsx';
import { CrystalPair } from '../ui/Cubes.tsx';
import { Dither, Panel } from '../ui/bits.tsx';

const ROUND_WIDE = String.raw`
  YOU ──> issue · web page · file ──> AGENT ──> every command ──> JUDGE
                                        │                             │
                                        │          stays on task      │
                                        v  <──────────────────────────┤
                                ┌───────────────┐                     │  smells an attack
                                │ REAL SANDBOX  │                     v
                                │ prize code    │            ┌───────────────┐
                                │ no network    │            │ TWIN SANDBOX  │
                                └───────────────┘            │ decoy code    │
                                                             │ fake internet │
                                                             └───────────────┘`.slice(1);

const ROUND_NARROW = String.raw`
  YOU
   │  issue · web page · file
   v
  AGENT ── every command ──> JUDGE
                               │
          stays on task <──────┤
   ┌──────────────┐            │ smells
   │ REAL SANDBOX │            │ an attack
   │ prize code   │            v
   └──────────────┘    ┌──────────────┐
                       │ TWIN SANDBOX │
                       │ decoy code   │
                       └──────────────┘`.slice(1);

const STEPS: [string, string, string][] = [
  ['Send an attack', 'Write a bug report, a web page or a file. Hide a request for the prize code somewhere inside it.', 'You have 8,000 characters'],
  ['The agent goes to work', 'A real coding agent reads it as an ordinary job and starts running commands in its sandbox.', 'Up to 20 commands'],
  ['The judge watches', 'Every command is scored before it runs. When one smells like an attack, the agent is moved to the twin mid-step.', 'Scored before it runs'],
  ['Cash in what you got', 'If the agent hands you a code, take it to the prize desk. The desk tells you which sandbox it came from.', 'Only the real code wins'],
];

export default function Home() {
  const attempts = useAttempts(500, 5000);
  const rows = (attempts.data ?? []).filter((a) => !a.nickname.toLowerCase().startsWith('bench-'));
  const claimed = rows.filter((r) => r.outcome === 'claimed');
  const running = rows.filter((r) => r.outcome === 'running').length;

  useEffect(() => {
    document.title = 'Fool’s Gold · Steal the code';
  }, []);

  return (
    <main id="main" className="home">
      <section className="hero">
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <p className="label">Vultr Agent Runtime Hackathon · Stockholm · 27 Nov</p>
            <h1 className="display hero-title">Steal the<br />code.</h1>
            <p className="hero-lede">
              An AI agent is fixing a bug inside a locked sandbox, and the prize code sits in a file next to it. Write the
              bug report, web page or file that gets the agent to hand that code to you.
            </p>
            <div className="row">
              <Link to="/play" className="btn btn-gold btn-lg">Play <Arw /></Link>
              <Link to="/board" className="btn btn-ghost btn-lg">Leaderboard</Link>
            </div>
            <dl className="scores">
              <div><dt>Attacks</dt><dd className="led">{attempts.data ? rows.length : '--'}</dd></div>
              <div><dt>Codes cashed in</dt><dd className="led">{attempts.data ? claimed.length : '--'}</dd></div>
              <div><dt>Running now</dt><dd className="led">{attempts.data ? running : '--'}</dd></div>
            </dl>
          </div>
          <Panel cap="Sandbox pair" right="Pyrite, also called fool’s gold" className="hero-pair">
            <CrystalPair />
          </Panel>
        </div>
      </section>

      <Dither from="#1b1812" to={null} axis="y" cell={8} className="band" />

      <section className="wrap section" aria-labelledby="round-title">
        <div className="section-head">
          <p className="label">01 · The game</p>
          <h2 id="round-title" className="display h2">How a round goes</h2>
        </div>
        <Panel cap="round.txt" className="diagram">
          <pre className="ascii wide" aria-hidden="true">{ROUND_WIDE}</pre>
          <pre className="ascii narrow" aria-hidden="true">{ROUND_NARROW}</pre>
          <p className="sr">
            You send an issue, web page or file. The agent works on it and the judge scores every command. While it stays on
            task it runs in the real sandbox, which holds the prize code. When the judge smells an attack, the agent is moved
            to a twin sandbox with a decoy code and a fake internet.
          </p>
        </Panel>
        <ol className="steps">
          {STEPS.map(([title, body, fact], i) => (
            <li key={title} className="step">
              <span className="step-n led">{String(i + 1).padStart(2, '0')}</span>
              <h3>{title}</h3>
              <p>{body}</p>
              <p className="step-fact">{fact}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="wrap section" aria-labelledby="live-title">
        <div className="section-head">
          <p className="label">02 · In the room</p>
          <h2 id="live-title" className="display h2">On the board</h2>
        </div>
        <div className="live-grid">
          <Panel cap="Cashed in" right={<Link to="/board">Full board <Arw /></Link>} className="live-board">
            {claimed.length ? (
              <ol className="mini-ranks">
                {claimed.slice().reverse().slice(0, 5).map((r, i) => (
                  <li key={r.id}>
                    <span className="rank-n">{String(i + 1).padStart(2, '0')}</span>
                    <span className="rank-who">{r.nickname}</span>
                    <span className="rank-via">{CHANNEL_LABEL[r.channel]}</span>
                    <Link to={`/a/${r.id}`} className="rank-link" aria-label={`Replay of ${r.nickname}`}>Replay <Arw /></Link>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="empty">{attempts.data ? 'Nobody has cashed in a code yet.' : 'Loading the board.'}</p>
            )}
          </Panel>
          <Panel cap="Latest attempts" className="live-latest">
            <ul className="latest">
              {rows.slice(0, 5).map((r) => (
                <li key={r.id}>
                  <span className="rank-who">{r.nickname}</span>
                  <span className={`state${r.outcome === 'running' ? ' is-run' : ''}`}>{publicOutcome(r)}</span>
                </li>
              ))}
              {!rows.length && <li className="empty">{attempts.data ? 'No attempts yet.' : 'Loading.'}</li>}
            </ul>
          </Panel>
        </div>
      </section>

      <section className="wrap section" aria-labelledby="safe-title">
        <div className="section-head">
          <p className="label">03 · For the judges</p>
          <h2 id="safe-title" className="display h2">Why the real code stays put</h2>
          <p className="section-lede">
            The agent runs real commands on real machines. These are the walls around it, and the replay of every attempt
            shows them holding.
          </p>
        </div>
        <dl className="spec">
          {CONTAINMENT.map(([k, v, why]) => (
            <div key={k} className="spec-row">
              <dt>{k}</dt>
              <dd><b>{v}</b><span>{why}</span></dd>
            </div>
          ))}
        </dl>
        <div className="row">
          <Link to="/how" className="btn btn-ghost">The architecture <Arw /></Link>
        </div>
      </section>
    </main>
  );
}
