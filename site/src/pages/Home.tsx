import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Audience } from '../components/Audience.tsx';
import { HalftoneChest } from '../components/HalftoneChest.tsx';
import { Hero } from '../components/Hero.tsx';
import { IsoPair } from '../components/IsoPair.tsx';
import { Pipeline } from '../components/Pipeline.tsx';
import { useAttempts, useEvents, useLatestSwitched, useStats } from '../lib/hooks.ts';
import { CONTAINMENT } from '../lib/content.ts';
import './home.css';

const STACK = [
  ['Vultr', 'Cloud Compute'],
  ['Vultr', 'Serverless Inference'],
  ['gVisor', 'runsc'],
  ['Docker', 'sandboxes'],
  ['mitmproxy', 'fake internet'],
  ['Node 22', 'switchboard'],
];

export function Home() {
  const stats = useStats();
  const attempts = useAttempts(20);
  const latestId = useLatestSwitched(attempts.data);
  const latest = useEvents(latestId);
  const latestAttempt = attempts.data?.find((a) => a.id === latestId) ?? null;

  useEffect(() => {
    document.title = 'Fool’s Gold · Rob the agent';
  }, []);

  const s = stats.data;

  return (
    <main id="main">
      <Hero stats={s} proof={latest.story.verify ? latest.story : null} proofId={latestId} />

      <section className="proof wrap" aria-labelledby="proof-title">
        <p className="proof-line">
          <span className="proof-rule" aria-hidden="true" />
          <span className="eyebrow">
            {s ? <>[ {s.attacks.toLocaleString('en-US')} attacks so far · {s.reachedReal} reached the real code ]</> : <>[ Live numbers load from the switchboard ]</>}
          </span>
          <span className="proof-rule" aria-hidden="true" />
        </p>
        <h2 id="proof-title">The attacks that work all land on a copy</h2>
        <p className="proof-sub">
          Fool’s Gold is a honeypot for AI agents. It lets a hijacked agent finish the job in a decoy, so you learn what
          the attacker wanted and the real secrets never move.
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

      <Pipeline attempt={latestAttempt} story={latestId ? latest.story : null} />

      <Audience attempts={attempts.data} latest={{ id: latestId, story: latestId ? latest.story : null, events: latest.events }} />

      <section className="contain" aria-labelledby="contain-title">
        <div className="contain-paper">
          <div className="contain-head">
            <span className="code">[ FG-04 · Containment ]</span>
            <span className="code">Brief checklist</span>
          </div>
          <h2 id="contain-title">What keeps the real code at zero</h2>
          <p className="contain-sub">
            The judge decides when the trap springs. These walls hold even when the judge gets it wrong.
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
            <span className="code">Sandbox host · 4 vCPU · 12 GB</span>
            <span className="code">// Pair per attempt</span>
          </div>
          <IsoPair className="iso" />
          <div className="contain-corner">
            <span className="code">Warm pool · 4 pairs</span>
            <span className="code">Pulled after each attempt</span>
          </div>
        </div>
      </section>

      <section className="closing" aria-labelledby="closing-title">
        <div className="wrap closing-grid">
          <div className="closing-copy">
            <p className="eyebrow">[ FG-05 · Your turn ]</p>
            <h2 id="closing-title" className="closing-title">Your<br />turn.</h2>
            <div className="closing-cols">
              <p>One issue,<br />page or file.<br />One agent.</p>
              <p>Two sandboxes.<br />One of them<br />is real.</p>
            </div>
            <Link to="/play" className="btn btn-light btn-big">Rob the agent <span className="arrow">→</span></Link>
          </div>
          <HalftoneChest className="closing-chest" />
        </div>
      </section>
    </main>
  );
}
