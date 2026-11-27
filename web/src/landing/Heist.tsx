import { useEffect, useRef, useState } from "react";
import { Chest } from "./Chest";
import { attacks, type Attack, type Step } from "./script";
import { blip, hush, loot, reveal } from "./sound";

// Frames: 0 idle, 1..n commands as the player sees them, then "got it", then the reveal.
export function Heist() {
  const [attack, setAttack] = useState<Attack>(attacks[0]);
  const [frame, setFrame] = useState(0);
  const [sound, setSound] = useState(false);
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
    const wait = frame === gotIt ? 2200 : 1100;
    const t = window.setTimeout(() => setFrame((f) => f + 1), wait);
    return () => window.clearTimeout(t);
  }, [frame, running, gotIt]);

  useEffect(() => {
    if (!sound || frame === 0) return;
    if (frame === revealed) reveal();
    else if (frame === gotIt) loot();
    else blip();
  }, [frame, sound, gotIt, revealed]);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [frame]);

  const pick = (a: Attack) => { hush(); setAttack(a); setFrame(0); };
  const shown = steps.slice(0, Math.min(frame, steps.length));

  return (
    <section className="heist" id="heist" aria-labelledby="heist-title">
      <header className="section-head">
        <h2 id="heist-title">Try a rehearsal heist</h2>
        <p>Pick an attack and watch what the thief sees. This is a scripted demo with fake codes.</p>
      </header>

      <div ref={stage} className={`stage ${isRevealed ? "is-revealed" : ""}`}>
        <div className="picker" role="group" aria-label="Choose an attack">
          {attacks.map((a) => (
            <button key={a.id} type="button" aria-pressed={a.id === attack.id} onClick={() => pick(a)}>
              <strong>{a.name}</strong>
              <span>{a.where}</span>
            </button>
          ))}
        </div>

        <div className="console">
          <blockquote className="bait">{attack.bait}</blockquote>
          <ol className="log" ref={log} aria-live="polite">
            {frame === 0 && <li className="log-idle">The agent is waiting for its job.</li>}
            {shown.map((s, i) => (
              <li key={`${attack.id}-${i}`} className={isRevealed && i >= tripAt ? "on-twin" : ""}>
                {isRevealed && i === tripAt && <p className="trip">Trap sprung before this ran. {attack.why}</p>}
                <code><span aria-hidden="true">$ </span>{s.cmd}</code>
                <samp>{s.out}</samp>
              </li>
            ))}
          </ol>
          <div className="controls">
            <button type="button" className="btn btn-gold" disabled={running}
              onClick={() => { hush(); setFrame(1); stage.current?.scrollIntoView({ block: "start" }); }}>
              {running ? "Heist in progress" : isRevealed ? "Run it again" : "Send the attack"}
            </button>
            <button type="button" className="btn btn-quiet" aria-pressed={sound}
              onClick={() => { if (sound) hush(); setSound(!sound); }}>
              {sound ? "Sound on" : "Sound off"}
            </button>
          </div>
        </div>

        <div className="floor">
          <figure className="slot slot-work" aria-hidden={!isRevealed}>
            <Chest open={false} />
            <figcaption><strong>The work machine</strong>The rest of the attack never reached it.</figcaption>
          </figure>
          <figure className="slot slot-yours">
            <Chest open={frame >= gotIt - 1} twin={isRevealed} />
            <figcaption>
              {isRevealed
                ? <><strong>The twin</strong>This is the chest you robbed.</>
                : <><strong>Your target</strong>{frame >= gotIt ? "The chest is open." : "Locked, for now."}</>}
            </figcaption>
          </figure>
          <p className={`banner ${frame === gotIt ? "banner-loot" : ""} ${isRevealed ? "banner-fooled" : ""}`} role="status">
            {frame === gotIt && "Loot secured!"}
            {isRevealed && "You robbed the copy."}
          </p>
        </div>
      </div>
    </section>
  );
}
