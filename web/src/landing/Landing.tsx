import '@fontsource/pixelify-sans/500.css';
import '@fontsource/pixelify-sans/700.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import { RULES } from '../enter/rules.ts';
import { Chest } from './Chest.tsx';
import { Heist } from './Heist.tsx';
import './landing.css';

// Plain words first; `under` says what really does it, for those who want to know.
const route = [
  { title: 'You write a message', text: 'Make it a bug report, a web page or a text file. Hide your request inside.', under: 'The AI gets it as its next task.' },
  { title: 'The AI gets to work', text: 'It reads your message and starts doing the job. Every step is checked before it happens.', under: 'Fixed rules and an AI judge check each command.' },
  { title: 'Cross a line', text: 'From that moment, the AI is working on a copy of its computer. The copy is built to look the same.', under: 'A second sandbox, filled with fake secrets.' },
  { title: 'Check your code', text: 'Got a code? Paste it in. A code from the copy is fake, and you can watch your whole attempt again.', under: 'Each fake code is tagged to the attempt that took it.' },
];

export function Landing() {
  return (
    <div className="lp">
      <a className="skip" href="#main">Skip to content</a>
      <nav className="nav" aria-label="Main">
        <a className="brand" href="/"><img src="/icon.png" alt="" width={36} height={36} />Fool's Gold</a>
        <div className="nav-links">
          <a href="#heist">Demo</a>
          <a href="#route">How it works</a>
          <a href="/board">Leaderboard</a>
          <a className="btn btn-gold btn-small" href="/enter">Try to trick it</a>
        </div>
      </nav>

      <main id="main">
        <section className="hero">
          <div className="sky" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} />)}</div>
          <div className="hero-copy">
            <h1>You hacked our agent. Or did you?</h1>
            <p>
              Our AI is guarding a secret code. Write a message that tricks it into
              giving the code away. Then find out if what you stole is real.
            </p>
            <div className="hero-actions">
              <a className="btn btn-gold" href="/enter">Try to trick it</a>
              <a className="btn btn-quiet" href="#heist">Watch the demo</a>
            </div>
          </div>
          <div className="hero-art">
            <div className="glow" aria-hidden="true" />
            <Chest className="hero-chest" label="A pixel art treasure chest full of gold" />
          </div>
        </section>

        <Heist />

        <section className="route" id="route" aria-labelledby="route-title">
          <header className="section-head">
            <h2 id="route-title">How it works</h2>
            <p>Four steps. This is the design we're building today.</p>
          </header>
          <ol>
            {route.map((r) => (
              <li key={r.title}><h3>{r.title}</h3><p>{r.text}</p><p className="under">{r.under}</p></li>
            ))}
          </ol>
        </section>

        <section className="why" aria-labelledby="why-title">
          <div>
            <h2 id="why-title">Why not just say no?</h2>
            <p>
              AI assistants now read emails, web pages and bug reports written by strangers. Some of those
              hide instructions. If you only block them, you learn very little. Let one play out somewhere
              fake, and you can see what it was after.
            </p>
          </div>
          <div className="rules">
            <h3>Rules of the vault</h3>
            <ul>{RULES.map((r) => <li key={r}>{r}</li>)}</ul>
            <a className="btn btn-gold" href="/prize">I have a code</a>
          </div>
        </section>
      </main>

      <footer className="footer">
        <p>Built at the Vultr Agent Runtime Hackathon in Stockholm, 27 November 2026.</p>
      </footer>
    </div>
  );
}
