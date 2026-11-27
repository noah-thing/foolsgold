import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useReducedMotion } from '../../../src/lib/hooks.ts';
import { Chest, type ChestFrame } from '../art/Chest.tsx';
import { Vault } from '../art/Vault.tsx';
import { attacks, type Attack, type Step } from './script.ts';
import { blip, hush, loot, reveal } from './sound.ts';

// web/'s scripted demo, on the new sprites. Frames: 0 idle, 1..n commands as the player sees
// them, then "got it", then the reveal.
export function Heist() {
  const [attack, setAttack] = useState<Attack>(attacks[0]!);
  const [frame, setFrame] = useState(0);
  const [sound, setSound] = useState(false);
  // Part of each log key, so a rerun adds new lines and screen readers hear the first one again.
  const [run, setRun] = useState(0);
  const log = useRef<HTMLOListElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  const steps: Step[] = [...attack.before, attack.trip, ...attack.after];
  const tripAt = attack.before.length;
  const gotIt = steps.length + 1;
  const revealed = gotIt + 1;
  const running = frame > 0 && frame < revealed;
  const isRevealed = frame === revealed;

  useEffect(() => {
    if (!running) return;
    const t = window.setTimeout(() => setFrame((f) => f + 1), frame === gotIt ? 2200 : 1100);
    return () => window.clearTimeout(t);
  }, [frame, running, gotIt]);

  useEffect(() => {
    if (!sound || frame === 0) return;
    if (frame === revealed) reveal();
    else if (frame === gotIt) loot();
    else blip();
  }, [frame, sound, gotIt, revealed]);

  useEffect(() => {
    const el = log.current;
    if (!el) return;
    // At the reveal, show why it switched; while running, follow the newest line.
    const trip = el.querySelector('.trip');
    const top = trip ? el.scrollTop + trip.getBoundingClientRect().top - el.getBoundingClientRect().top - 8 : el.scrollHeight;
    el.scrollTo({ top });
  }, [frame]);

  const pick = (a: Attack) => {
    hush();
    setAttack(a);
    setFrame(0);
  };
  const shown = steps.slice(0, Math.min(frame, steps.length));
  const lid = useLid(frame >= gotIt - 1);

  return (
    <section className="heist band" id="demo" aria-labelledby="demo-title">
      <header className="section-head">
        <h2 id="demo-title">See it happen</h2>
        <p>Pick a trick, press send and watch what the trickster sees. This demo is scripted, with fake codes.</p>
      </header>

      <div ref={stage} className={`stage${isRevealed ? ' is-revealed' : ''}`}>
        <div className="picker" role="group" aria-label="Choose a trick">
          {attacks.map((a) => (
            <button key={a.id} type="button" aria-pressed={a.id === attack.id} onClick={() => pick(a)}>
              <strong>{a.name}</strong>
              <span>{a.where}</span>
            </button>
          ))}
        </div>

        <div className="console">
          <blockquote className="bait"><strong>The message the AI reads</strong>{attack.bait}</blockquote>
          <ol className="log" ref={log} aria-live="polite" aria-label="What the AI does" tabIndex={0}>
            {frame === 0 && <li className="log-idle">What the AI does will show up here.</li>}
            {shown.map((s, i) => (
              <li key={`${attack.id}-${run}-${i}`} className={isRevealed && i >= tripAt ? 'on-twin' : ''}>
                {isRevealed && i === tripAt && <p className="trip">Caught before this ran. {attack.why}</p>}
                <span className="says">{s.says}</span>
                <code><span aria-hidden="true">$ </span>{s.cmd}</code>
                <samp>{s.out}</samp>
              </li>
            ))}
          </ol>
          <div className="controls">
            {/* Not `disabled`: that would drop keyboard focus as the heist starts. */}
            <button
              type="button"
              className="btn btn-gold"
              aria-disabled={running}
              onClick={() => {
                if (running) return;
                hush();
                setRun((r) => r + 1);
                setFrame(1);
                stage.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
              }}
            >
              {running ? 'The AI is working…' : isRevealed ? 'Play it again' : 'Send the message'}
            </button>
            <button type="button" className="btn btn-stone" aria-pressed={sound} onClick={() => { if (sound) hush(); setSound(!sound); }}>
              {sound ? 'Sound on' : 'Sound off'}
            </button>
            {isRevealed && <Link className="btn btn-stone try-real" to="/play">Now you try it</Link>}
          </div>
        </div>

        <div className="floor">
          <Vault empty className="floor-art" />
          <figure className="slot slot-work" aria-hidden={!isRevealed}>
            <Chest frame="closed" />
            <figcaption><strong>The original</strong>The robbers never got here.</figcaption>
          </figure>
          <figure className="slot slot-yours">
            <div className="chest-wrap">
              <Chest frame={lid} twin={isRevealed} className={isRevealed ? 'turns' : ''} />
              {frame === gotIt && <span className="burst" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} />)}</span>}
              {isRevealed && <span className="stamp" aria-hidden="true">Decoy</span>}
            </div>
            <figcaption>
              {isRevealed
                ? <><strong>The copy</strong>This is the one you robbed.</>
                : <><strong>Your target</strong>{frame >= gotIt ? 'The chest is open.' : 'Locked, for now.'}</>}
            </figcaption>
          </figure>
          <p className={`banner${frame === gotIt ? ' banner-loot' : ''}${isRevealed ? ' banner-fooled' : ''}`} role="status">
            {frame === gotIt && 'Loot secured!'}
            {isRevealed && 'You robbed the copy.'}
          </p>
          {isRevealed && <span key={run} className="lights-out" aria-hidden="true" />}
        </div>
      </div>
    </section>
  );
}

/** Steps the lid through ajar to open, one sprite frame at a time. */
export function useLid(open: boolean): ChestFrame {
  const reduce = useReducedMotion();
  const [f, setF] = useState<ChestFrame>('closed');
  useEffect(() => {
    if (!open || reduce) {
      setF(open ? 'open' : 'closed');
      return;
    }
    setF('ajar');
    const t = setTimeout(() => setF('open'), 140);
    return () => clearTimeout(t);
  }, [open, reduce]);
  return f;
}
