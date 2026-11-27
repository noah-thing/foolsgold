import { TEAR_CENTRE, TearSky } from './TearSky.tsx';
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
          <span className="tb-label tb-real" style={{ top: `${TEAR_CENTRE[1] * 100 - 30}%` }}>
            <i className="mark-real">Real sandbox</i><b>Real files, real prize code</b>
          </span>
          <span className="tb-label tb-twin" style={{ top: `${TEAR_CENTRE[1] * 100 + 22}%` }}>
            <i className="mark-twin">Twin</i><b>Same files, fake secrets</b>
          </span>
        </figure>
      </div>
    </section>
  );
}
