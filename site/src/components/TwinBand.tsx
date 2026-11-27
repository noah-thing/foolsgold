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
            Every attempt gets two sandboxes that look the same from the inside: same hostname, same user, same files.
            The real one holds the prize code. The twin holds fake secrets.
          </p>
          <p>
            The moment a command crosses the line, the agent keeps working in the twin, so the code it hands over is a
            fake. The attacker finds out at the prize desk.
          </p>
        </div>
        <figure className="twinband-frame">
          <TearSky className="twinband-canvas" />
          <div className="grain" aria-hidden="true" />
          <Anno at={[31, 20]} to={[39, 35]} align="end" label="Real sandbox" value="real files · real prize code" />
          <Anno at={[72, 77]} to={[62, 61]} label="Twin" value="same files · fake secrets" />
        </figure>
      </div>
    </section>
  );
}
