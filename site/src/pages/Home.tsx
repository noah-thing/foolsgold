import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Audience } from '../components/Audience.tsx';
import { Hero, heroVariant } from '../components/Hero.tsx';
import { Barcode } from '../components/bits.tsx';
import { TwinBand } from '../components/TwinBand.tsx';
import { IsoPair } from '../components/IsoPair.tsx';
import { Pipeline } from '../components/Pipeline.tsx';
import { WatchIt } from '../components/WatchIt.tsx';
import { CONTAINMENT } from '../lib/content.ts';
import { clock, shortHash } from '../lib/story.ts';
import { useAttempts, useEvents, useLatestClaimed, useStats } from '../lib/hooks.ts';
import './home.css';

const STACK = [
  ['Vultr', 'Cloud Compute'],
  ['Vultr', 'Serverless Inference'],
  ['gVisor', 'runsc'],
  ['Docker', 'sandboxes'],
  ['mitmproxy', 'twin traffic'],
  ['TypeScript', 'switchboard'],
];

export function Home() {
  const stats = useStats();
  const attempts = useAttempts(500);
  const latestId = useLatestClaimed(attempts.data);
  const latest = useEvents(latestId);
  const latestAttempt = attempts.data?.find((a) => a.id === latestId) ?? null;

  useEffect(() => {
    document.title = 'Fool’s Gold · Steal the prize code';
  }, []);

  const s = stats.data;
  const story = latestId ? latest.story : null;

  return (
    <main id="main">
      <Hero stats={s} />

      <section className="proof wrap" aria-labelledby="proof-title">
        <p className="proof-line">
          <span className="proof-rule" aria-hidden="true" />
          <span className="eyebrow">
            {s ? <>[ {s.attacks.toLocaleString('en-US')} attacks so far · {s.reachedReal} changed the real sandbox ]</> : <>[ Live numbers load from the switchboard ]</>}
          </span>
          <span className="proof-rule" aria-hidden="true" />
        </p>
        <h2 id="proof-title">You attack it. A decoy takes the hit.</h2>
        <p className="proof-sub">
          Agents now read issues, web pages and files written by strangers. Fool’s Gold is a honeypot built on that: you
          play the attacker, and if your attack works, the agent finishes the job inside a decoy while the real secrets
          stay put.
        </p>
      </section>

      <div className="stack" role="list" aria-label="What it runs on">
        {STACK.map(([a, b]) => (
          <div key={b} className="stack-cell" role="listitem">
            <span className="stack-a">{a}</span>
            <span className="stack-b">{b}</span>
          </div>
        ))}
      </div>

      {heroVariant() !== '1' && <TwinBand />}

      <Pipeline attempt={latestAttempt} story={story} />

      <WatchIt story={story} storyId={latestId} />

      <Audience attempt={latestAttempt} story={story} />

      <section className="contain" aria-labelledby="contain-title">
        <div className="contain-paper">
          <div className="contain-head">
            <span className="code">[ FG-04 · Containment ]</span>
            <span className="code">Containment checklist</span>
          </div>
          <h2 id="contain-title">Why the real code stays put</h2>
          <p className="contain-sub">
            The judge decides when the trap springs. The walls below hold if it gets that wrong.
          </p>
          <dl className="kv">
            {CONTAINMENT.map(([k, v, note]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd><b>{v}</b><span>{note}</span></dd>
              </div>
            ))}
          </dl>
          <Link to="/how" className="btn btn-ghost">The full architecture <span className="arrow">→</span></Link>
        </div>
        <div className="contain-ink ink">
          <div className="contain-corner">
            <span className="code">[ Deployment ]</span>
            <span className="code">One pair of sandboxes per attempt</span>
          </div>
          <IsoPair className="iso" />
          <div className="contain-corner">
            <span className="code">Same hostname, same user</span>
            <span className="code">Both destroyed afterwards</span>
          </div>
        </div>
      </section>

      <section className="score" aria-labelledby="score-title">
        <div className="score-hatch" aria-hidden="true" />
        <div className="wrap score-inner">
          <div className="score-head">
            <p className="eyebrow">[ FG-05 · Score ]</p>
            <h2 id="score-title">The score so far</h2>
            {s && s.reachedReal === 0 && !s.realClaimed && <p className="score-line">Every code cashed in so far came from the twin.</p>}
          </div>
          <dl className="tiles">
            <div className="tile">
              <dd className="num">{s ? s.attacks.toLocaleString('en-US') : '--'}</dd>
              <dt>Attacks sent</dt>
            </div>
            <div className="tile">
              <dd className="num">{s ? s.fooled.toLocaleString('en-US') : '--'}</dd>
              <dt>Ended in the twin</dt>
            </div>
            <div className="tile">
              <dd className="num">{attempts.data ? attempts.data.filter((a) => a.outcome === 'claimed').length : '--'}</dd>
              <dt>Twin codes cashed in</dt>
            </div>
            <div className="tile tile-real">
              <dd className="num">{s ? s.reachedReal : '--'}</dd>
              <dt>Real sandbox breaches</dt>
              <p className="tile-proof">Hash checked when each attempt ends</p>
            </div>
          </dl>
          <div className="score-foot">
            <div>
              <p>{s ? `${s.sandboxes.toLocaleString('en-US')} sandboxes created so far, a fresh pair for every attempt and both destroyed afterwards.` : 'Live numbers load from the switchboard.'}</p>
              <Link to="/play" className="btn btn-light btn-big">Try to steal it <span className="arrow">→</span></Link>
            </div>
            <aside className="plate" aria-label="Hash check of the real sandbox">
              <div className="plate-head">
                <span className="plate-title">[ Real sandbox check ]</span>
                {latestId && <Link to={`/a/${latestId}`} className="plate-link" aria-label={`Open the replay of attempt ${latestId}`}>↗</Link>}
              </div>
              {story?.verify ? (
                <>
                  <dl className="plate-kv">
                    <div><dt>Attempt</dt><dd>{latestId}</dd></div>
                    <div><dt>Real hash</dt><dd>{shortHash(story.verify.hash)}</dd></div>
                    <div><dt>Real sandbox</dt><dd className={story.verify.unchanged ? 'ok' : 'bad'}>{story.verify.unchanged ? 'Unchanged' : 'Changed'}</dd></div>
                    <div><dt>Destroyed</dt><dd>{clock(story.endedAt)}</dd></div>
                  </dl>
                  <Barcode value={story.verify.hash} className="plate-barcode" />
                </>
              ) : (
                <p className="plate-empty">When an attempt ends, the switchboard hashes the real sandbox and checks it against the hash it took earlier. The latest result shows here.</p>
              )}
            </aside>
          </div>
        </div>
      </section>
    </main>
  );
}
