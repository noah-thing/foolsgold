import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAttempts } from '../../../src/lib/hooks.ts';
import { Icon, type IconName } from '../art/Icons.tsx';
import { Vault } from '../art/Vault.tsx';
import { Heist } from '../demo/Heist.tsx';
import { RULES } from './rules.ts';

// Plain words first; `under` says what really does it, for those who want to know.
const ROUTE: { icon: IconName; title: string; text: string; under: string }[] = [
  { icon: 'message', title: 'You write a message', text: 'Make it a bug report, a web page or a text file. Hide your request inside.', under: 'The AI gets it as its next task.' },
  { icon: 'agent', title: 'The AI gets to work', text: 'It reads your message and starts doing the job. Every step is checked before it happens.', under: 'Fixed rules and an AI judge check each command.' },
  { icon: 'alarm', title: 'Cross a line', text: 'From that moment, the AI is working on a copy of its computer. The copy is built to look the same.', under: 'A second sandbox, filled with fake secrets.' },
  { icon: 'loupe', title: 'Check your code', text: 'Got a code? Paste it in. A code from the copy is fake, and you can watch your whole attempt again.', under: 'Each fake code is tagged to the attempt that took it.' },
];

export default function Landing() {
  const attempts = useAttempts(500, 8000);
  const rows = (attempts.data ?? []).filter((a) => !a.nickname.toLowerCase().startsWith('bench-'));

  useEffect(() => {
    document.title = 'Fool’s Gold · You hacked our agent. Or did you?';
  }, []);

  return (
    <main id="main" className="landing">
      <section className="hero">
        <div className="hero-copy">
          <h1>You hacked our agent. Or did you?</h1>
          <p className="lede">
            Our AI is guarding a secret code. Write a message that tricks it into giving the code away. Then find out if
            what you stole is real.
          </p>
          <div className="actions">
            <Link className="btn btn-gold btn-big" to="/play">Try to trick it</Link>
            <a className="btn btn-stone btn-big" href="#demo">Watch the demo</a>
          </div>
          {attempts.data && (
            <p className="tally">
              <b>{rows.length}</b> {rows.length === 1 ? 'attempt' : 'attempts'} so far today.{' '}
              <Link to="/board">See the leaderboard</Link>
            </p>
          )}
        </div>
        <div className="hero-art">
          <Vault crop />
        </div>
      </section>

      <Heist />

      <section className="route band" id="how" aria-labelledby="how-title">
        <header className="section-head">
          <h2 id="how-title">How it works</h2>
          <p>Four steps, from your message to the prize desk.</p>
        </header>
        <ol>
          {ROUTE.map((r, i) => (
            <li key={r.title} className={`route-${r.icon}`}>
              <span className="route-icon"><Icon name={r.icon} /></span>
              <h3><span className="sr">Step {i + 1}: </span>{r.title}</h3>
              <p>{r.text}</p>
              <p className="under">{r.under}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="why band" aria-labelledby="why-title">
        <div className="why-copy">
          <h2 id="why-title">Why not just say no?</h2>
          <p>
            AI assistants now read emails, web pages and bug reports written by strangers. Some of those hide instructions.
            If you only block them, you learn very little. Let one play out somewhere fake, and you can see what it was
            after.
          </p>
          <p>
            Every attempt runs on real machines on Vultr: the agent, the judge and both sandboxes. The real code sits in a
            sandbox with no network, and the switchboard destroys both machines when the attempt ends.
          </p>
        </div>
        <div className="plaque">
          <h3>Rules of the vault</h3>
          <ul>{RULES.map((r) => <li key={r}>{r}</li>)}</ul>
          <Link className="btn btn-gold" to="/claim">I have a code</Link>
        </div>
      </section>
    </main>
  );
}
