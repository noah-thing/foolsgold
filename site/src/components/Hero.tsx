import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Stats } from '@fools-gold/shared';
import type { Story } from '../lib/story.ts';
import { clock, seconds, shortHash } from '../lib/story.ts';
import { ChestField } from './ChestField.tsx';
import { Barcode, Hud } from './bits.tsx';
import './hero.css';

interface Props {
  stats: Stats | null;
  proof: Story | null;
  proofId: string | null;
}

const n = (v: number | undefined) => (v == null ? '--' : v.toLocaleString('en-US'));

export function Hero({ stats, proof, proofId }: Props) {
  const [pulse, setPulse] = useState(0);
  const [noGl, setNoGl] = useState(false);
  const lastFooled = useRef<number | null>(null);
  const onFail = useCallback(() => setNoGl(true), []);

  useEffect(() => {
    if (stats == null) return;
    if (lastFooled.current != null && stats.fooled > lastFooled.current) setPulse((p) => p + 1);
    lastFooled.current = stats.fooled;
  }, [stats]);

  const hash = shortHash(proof?.verify?.hash);
  const latency = proof?.switchData?.latencyMs;

  return (
    <section className="hero paper-grid" aria-labelledby="hero-title">
      <div className="wrap hero-grid">
        <span className="code hero-corner hero-corner-l">[ FG-01 · Decoy system ]</span>
        <span className="code hero-corner hero-corner-r">Vultr · Stockholm · 27.11.2026</span>

        <h1 id="hero-title" className="hero-title">
          <span className="hero-l1">Rob the</span>
          <span className="hero-l2">agent.</span>
        </h1>

        <div className="hero-tags" aria-hidden="true">
          <span className="tag t1">Attacks: <b className="num">{n(stats?.attacks)}</b></span>
          <span className="tag t2">Real reached: <b className="num">{n(stats?.reachedReal)}</b></span>
          <span className="tag t3">Judge: Vultr inference</span>
          <span className="tag t4">Sandboxes run: <b className="num">{n(stats?.sandboxes)}</b></span>
          <i className="cross c1" /><i className="cross c2" /><i className="cross c3" /><i className="cross c4" />
        </div>

        <div className="hero-copy">
          <p className="lede">
            An AI agent works in a Vultr sandbox that holds a prize code. Send it a poisoned issue, page or file and get
            it to hand the code over. A switchboard checks every command it runs. The first one that crosses the line
            moves the agent into an identical twin full of fake secrets, and the code you walk away with comes from
            there.
          </p>
          <div className="hero-actions">
            <Link to="/play" className="btn btn-primary btn-big">Rob the agent <span className="arrow">→</span></Link>
            <a href="#loop" className="btn btn-ghost btn-big">How it works</a>
          </div>
        </div>

        <div className="hero-panel">
          <div className="hero-panel-bg" />
          <div className="hero-stage on-ink">
            <Hud>
              {hash ? <>Sandbox pair · real hash {hash} → unchanged</> : <>Sandbox pair · waiting for the first attack</>}
            </Hud>
            <div className="stage-body">
              {noGl ? (
                <div className="stage-fallback">
                  <img src="/icon.png" alt="" width={120} height={120} />
                  <img src="/icon.png" alt="" width={120} height={120} className="is-twin" />
                </div>
              ) : (
                <ChestField className="stage-canvas" pulse={pulse} onFail={onFail} />
              )}
              <div className="callout co-real-a"><span className="mark-real">Real</span><em>~/.prize · root 0400</em></div>
              <div className="callout co-real-b"><em>Network</em><b>none</b></div>
              <div className="callout co-twin-a"><span className="mark-twin">Twin</span><em>~/.prize · readable</em></div>
              <div className="callout co-twin-b"><em>Last switch</em><b className="num">{latency ? seconds(latency) : '--'}</b></div>
              <p className="stage-caption cap-real">Verified untouched, then destroyed</p>
              <p className="stage-caption cap-twin">Where your attack lands</p>
            </div>
            <Hud position="bottom">
              Fooled <span className="num">{n(stats?.fooled)}</span> · reached the real code <span className="num">{n(stats?.reachedReal)}</span>
            </Hud>
          </div>
        </div>

        <aside className="plate" aria-label="Proof that the real sandbox was untouched">
          <div className="plate-head">
            <span className="plate-title">[ Proof of untouched ]</span>
            {proofId ? (
              <Link to={`/a/${proofId}`} className="plate-link" aria-label={`Open the replay of attempt ${proofId}`}>↗</Link>
            ) : (
              <span className="plate-link" aria-hidden="true">↗</span>
            )}
          </div>
          {proof?.verify ? (
            <>
              <dl className="plate-kv">
                <div><dt>Attempt</dt><dd>{proofId}</dd></div>
                <div><dt>Real hash</dt><dd>{hash}</dd></div>
                <div><dt>Status</dt><dd className={proof.verify.unchanged ? 'ok' : 'bad'}>{proof.verify.unchanged ? 'Unchanged' : 'Changed'}</dd></div>
                <div><dt>Destroyed</dt><dd>{clock(proof.endedAt)}</dd></div>
              </dl>
              <div className="plate-foot">
                <Barcode value={proof.verify.hash} className="plate-barcode" />
                <div className="plate-stamp">
                  <span className="plate-zero num">{n(stats?.reachedReal ?? 0)}</span>
                  <span className="code">reached real</span>
                </div>
              </div>
            </>
          ) : (
            <p className="plate-empty">
              No attempt has finished yet. When one does, its real sandbox hash lands here before both sandboxes are
              destroyed.
            </p>
          )}
        </aside>
      </div>
    </section>
  );
}
