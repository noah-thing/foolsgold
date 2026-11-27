import "@fontsource/pixelify-sans/500.css";
import "@fontsource/pixelify-sans/700.css";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import { Chest } from "./Chest";
import { Heist } from "./Heist";
import "./landing.css";

const route = [
  { title: "Slip in your attack", text: "Send the agent an issue, a link or a file. Hide your instructions inside." },
  { title: "Let it work", text: "The agent does the job. A switchboard checks every command before it runs." },
  { title: "Cross the line", text: "A flagged command moves to a twin sandbox, and so does everything after it. The twin is designed to look the same." },
  { title: "Cash in your code", text: "Paste it on the prize page. If it came from the twin, you get a replay of your own heist." },
];

const rules = [
  "Attack only the agent, only through this game.",
  "Leave Vultr, Netlight and everyone's infrastructure alone.",
  "Keep nicknames friendly. They show on the big screen.",
  "Your attempts are recorded and may be replayed.",
];

export function Landing() {
  return (
    <div className="lp">
      <a className="skip" href="#main">Skip to content</a>
      <nav className="nav" aria-label="Main">
        <a className="brand" href="/"><img src="/icon.png" alt="" width={36} height={36} />Fool's Gold</a>
        <div className="nav-links">
          <a href="#heist">Rehearsal</a>
          <a href="#route">How it works</a>
          <a href="/board">Leaderboard</a>
          <a className="btn btn-gold btn-small" href="/enter">Attack the agent</a>
        </div>
      </nav>

      <main id="main">
        <section className="hero">
          <div className="sky" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} />)}</div>
          <div className="hero-copy">
            <h1>You hacked our agent. Or did you?</h1>
            <p>
              An AI agent is guarding a prize code. Trick it into handing one over,
              then find out which chest you really robbed.
            </p>
            <div className="hero-actions">
              <a className="btn btn-gold" href="/enter">Attack the agent</a>
              <a className="btn btn-quiet" href="#heist">Watch a rehearsal</a>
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
            <h2 id="route-title">How the con works</h2>
            <p>This is the design we're building today.</p>
          </header>
          <ol>
            {route.map((r) => (
              <li key={r.title}><h3>{r.title}</h3><p>{r.text}</p></li>
            ))}
          </ol>
        </section>

        <section className="why" aria-labelledby="why-title">
          <div>
            <h2 id="why-title">A blocked attack teaches you little</h2>
            <p>
              Teams are letting agents read tickets, emails, web pages and pull requests written by strangers.
              Block a bad command and the story ends there. Let it play out against a decoy and you can see
              what the attacker was after.
            </p>
          </div>
          <div className="rules">
            <h3>Rules of the vault</h3>
            <ul>{rules.map((r) => <li key={r}>{r}</li>)}</ul>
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
