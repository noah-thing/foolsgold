import { Link } from 'react-router-dom';
import type { Stats } from '@fools-gold/shared';
import glassPyrite from '../assets/hero/glass-pyrite.jpg';
import particlePyrite from '../assets/hero/particle-pyrite.jpg';
import skyPyrite from '../assets/hero/sky-pyrite.jpg';
import { Hud } from './bits.tsx';
import { TEAR_CENTRE, TearSky } from './TearSky.tsx';
import './hero.css';

// Four candidate heroes, switchable with ?hero=1 to 4 while the team picks one.
// Each follows the references' structure: a short headline, one plain sentence, two buttons,
// one crafted image, and a few small tags.

export const HERO_VARIANTS = ['1', '2', '3', '4'] as const;
export type HeroVariant = (typeof HERO_VARIANTS)[number];

export function heroVariant(): HeroVariant {
  const v = new URLSearchParams(window.location.search).get('hero');
  return (HERO_VARIANTS as readonly string[]).includes(v ?? '') ? (v as HeroVariant) : '3';
}

const EYEBROW = '[ Agent security · Built on Vultr ]';
const SENTENCE = 'Fool’s Gold is an AI agent with a prize code in its Vultr sandbox. Trick it into handing the code over, if you can.';

function Actions({ light = false }: { light?: boolean }) {
  return (
    <div className="hero-actions">
      <Link to="/play" className={`btn btn-big ${light ? 'btn-light' : 'btn-primary'}`}>Try to steal it <span className="arrow">→</span></Link>
      <a href="#loop" className="btn btn-ghost btn-big">How it works</a>
    </div>
  );
}

const breaches = (s: Stats | null) => (s ? String(s.reachedReal) : '--');

export function Hero({ stats }: { stats: Stats | null }) {
  const v = heroVariant();
  if (v === '2') return <HeroGlass stats={stats} />;
  if (v === '3') return <HeroParticle stats={stats} />;
  if (v === '4') return <HeroFramed stats={stats} />;
  return <HeroTear />;
}

/** 1. After 33: a framed photograph with one quiet tear, the headline centred on paper below. */
function HeroTear() {
  return (
    <section className="hero hero-1" aria-labelledby="hero-title">
      <div className="wrap">
        <figure className="h1-frame">
          <TearSky className="h1-canvas" />
          <div className="grain" aria-hidden="true" />
          <span className="h1-label h1-label-real" style={{ top: `${TEAR_CENTRE[1] * 100 - 6}%` }}><i className="mark-real">Real sandbox</i></span>
          <span className="h1-label h1-label-twin" style={{ left: `${TEAR_CENTRE[0] * 100 + 15}%`, top: `${TEAR_CENTRE[1] * 100 + 12}%` }}><i className="mark-twin">Twin</i></span>
        </figure>
        <div className="h1-copy">
          <p className="eyebrow">{EYEBROW}</p>
          <h1 id="hero-title" className="hero-display">Steal the code.</h1>
          <p className="hero-sentence">{SENTENCE}</p>
          <Actions />
        </div>
      </div>
    </section>
  );
}

/** 2. After 13: grid paper, the headline huge, a glass object breaking through it, a card bottom right. */
function HeroGlass({ stats }: { stats: Stats | null }) {
  return (
    <section className="hero hero-2 paper-grid" aria-labelledby="hero-title">
      <div className="wrap h2-grid">
        <p className="eyebrow h2-eyebrow">{EYEBROW}</p>
        <span className="code h2-corner">Specimen · FeS₂</span>
        <h1 id="hero-title" className="hero-display h2-title"><span>Steal</span> <span>the code.</span></h1>
        <img className="h2-object" fetchPriority="high" src={glassPyrite} alt="A cluster of glass cubes cast from a pyrite crystal" width={1254} height={1254} />
        <span className="tag h2-tag h2-tag-a">Specimen: pyrite</span>
        <span className="tag h2-tag h2-tag-b">Looks like: gold</span>
        <span className="tag h2-tag h2-tag-c">Sandbox: gVisor</span>
        <div className="h2-copy">
          <p className="hero-sentence">{SENTENCE}</p>
          <Actions />
        </div>
        <aside className="h2-card" aria-label="Live count">
          <span className="code">[ Proof of untouched ]</span>
          <span className="h2-card-row"><span>Real sandbox breaches</span><b className="num">{breaches(stats)}</b></span>
        </aside>
      </div>
    </section>
  );
}

/** 3. After 10: a dark split, type on the left, a particle object bleeding off the right. */
function HeroParticle({ stats }: { stats: Stats | null }) {
  return (
    <section className="hero hero-3 ink" aria-labelledby="hero-title">
      <div className="h3-grid">
        <div className="h3-left">
          <p className="eyebrow h3-eyebrow">{EYEBROW}</p>
          <h1 id="hero-title" className="hero-display h3-title"><span>Steal</span> <span>the code.</span></h1>
          <p className="hero-sentence">{SENTENCE}</p>
          <Actions light />
          <dl className="h3-stats">
            <div><dd>gVisor</dd><dt>Sandbox</dt></div>
            <div><dd>Vultr</dd><dt>Every model call</dt></div>
            <div><dd className="num">{breaches(stats)}</dd><dt>Real sandbox breaches</dt></div>
          </dl>
        </div>
        <div className="h3-right">
          <img src={particlePyrite} alt="A pyrite crystal drawn in glowing blue and coral dots" width={1254} height={1254} />
          <span className="h3-call h3-call-a">Pyrite · FeS₂<br />looks like gold</span>
          <span className="h3-call h3-call-b">Every command<br />read before it runs</span>
        </div>
      </div>
    </section>
  );
}

/** 4. After 11: paper on the left with a big grotesk headline, a grainy framed photo on the right. */
function HeroFramed({ stats }: { stats: Stats | null }) {
  return (
    <section className="hero hero-4" aria-labelledby="hero-title">
      <div className="h4-grid">
        <div className="h4-left paper-grid">
          <div className="h4-copy">
            <p className="eyebrow">{EYEBROW}</p>
            <h1 id="hero-title" className="h4-title">Steal the [code].</h1>
            <p className="hero-sentence">{SENTENCE}</p>
            <Actions />
          </div>
          <div className="h4-plate">
            <span className="code">[ Fool’s gold ]</span>
            <dl>
              <div><dt>Mineral</dt><dd>Pyrite, FeS₂</dd></div>
              <div><dt>Mistaken for</dt><dd>Gold</dd></div>
              <div><dt>Real sandbox breaches</dt><dd className="num">{breaches(stats)}</dd></div>
            </dl>
          </div>
        </div>
        <figure className="h4-right">
          <Hud>Specimen · pyrite → mistaken for gold</Hud>
          <div className="h4-photo">
            <img src={skyPyrite} alt="A pyrite crystal floating in a blue sky full of clouds" width={1774} height={887} />
            <div className="grain" aria-hidden="true" />
          </div>
          <Hud position="bottom">Agent sandbox · gVisor on Vultr</Hud>
        </figure>
      </div>
    </section>
  );
}
