import { Anno } from './Anno.tsx';
import { TearSky } from './TearSky.tsx';
import './twinband.css';

/** The idea in one picture: tear through the real sky and you find the same sky again. After 33 and 10. */
export function TwinBand() {
  return (
    <section className="twinband" aria-labelledby="twinband-title">
      <div className="wrap twinband-grid">
        <div className="twinband-copy">
          <p className="eyebrow">[ FG-01 · The twin ]</p>
          <h2 id="twinband-title">Break through and you land in an exact copy</h2>
          <p>
            Every attempt gets two sandboxes that look the same from the inside: same hostname, same user, same project.
            The real one holds the prize code. The twin holds fake secrets.
          </p>
          <p>
            A switchboard outside both sandboxes routes every command the agent sends to one sandbox or the other. The moment a command crosses the
            line, it sends that command and every later one to the twin, so the code the agent hands over is a fake.
            The attacker finds out at the prize desk.
          </p>
        </div>
        <figure className="twinband-frame">
          <TearSky className="twinband-canvas" />
          <div className="grain" aria-hidden="true" />
          <Anno at={[31, 20]} to={[39, 35]} align="end" label="Real sandbox" value="real project · real prize code" />
          <Anno at={[72, 77]} to={[62, 61]} label="Twin" value="same project · fake secrets" />
        </figure>
      </div>
    </section>
  );
}
