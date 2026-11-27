import { Link } from 'react-router-dom';
import type { Stats } from '@fools-gold/shared';
import skyPyrite from '../assets/hero/sky-pyrite.jpg';
import { Hud } from './bits.tsx';
import './hero.css';

// After 11: paper on the left with a big grotesk headline, a grainy framed photo on the right
// with HUD strips. The photo is pyrite, the mineral called fool's gold.

const breaches = (s: Stats | null) => (s ? String(s.reachedReal) : '--');

export function Hero({ stats }: { stats: Stats | null }) {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-grid">
        <div className="hero-left paper-grid">
          <div className="hero-copy">
            <p className="eyebrow">[ Agent security · Built on Vultr ]</p>
            <h1 id="hero-title" className="hero-title">Steal the [code].</h1>
            <p className="hero-sentence">
              Fool’s Gold is an AI agent with a prize code in its Vultr sandbox. Trick it into handing the code over, if
              you can.
            </p>
            <div className="hero-actions">
              <Link to="/play" className="btn btn-big btn-primary">Try to steal it <span className="arrow">→</span></Link>
              <a href="#loop" className="btn btn-ghost btn-big">How it works</a>
            </div>
          </div>
          <div className="hero-plate">
            <span className="code">[ Fool’s gold ]</span>
            <dl>
              <div><dt>Mineral</dt><dd>Pyrite, FeS₂</dd></div>
              <div><dt>Mistaken for</dt><dd>Gold</dd></div>
              <div><dt>Real sandbox breaches</dt><dd className="num">{breaches(stats)}</dd></div>
            </dl>
          </div>
        </div>
        <figure className="hero-right">
          <Hud>Specimen · pyrite → mistaken for gold</Hud>
          <div className="hero-photo">
            <img src={skyPyrite} alt="A pyrite crystal floating in a blue sky full of clouds" width={1400} height={700} fetchPriority="high" />
            <div className="grain" aria-hidden="true" />
          </div>
          <Hud position="bottom">Agent sandbox · gVisor on Vultr</Hud>
        </figure>
      </div>
    </section>
  );
}
