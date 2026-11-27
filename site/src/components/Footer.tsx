import { Link } from 'react-router-dom';
import { AsciiBand } from './AsciiBand.tsx';
import './footer.css';

export function Footer() {
  return (
    <footer className="footer">
      <AsciiBand className="footer-band" />
      <div className="wrap footer-grid">
        <div className="footer-brand">
          <img src="/icon.png" alt="" width={40} height={40} />
          <p>
            Fool’s Gold was built in one day at the Vultr Agent Runtime Hackathon, Stockholm MLOps #42, hosted at Netlight
            on 27 November 2026.
          </p>
        </div>
        <dl className="footer-kv">
          <div><dt>Play</dt><dd><Link to="/play">Rob the agent</Link></dd></div>
          <div><dt>Prize</dt><dd><Link to="/claim">Check a code</Link></dd></div>
          <div><dt>Scores</dt><dd><Link to="/board">Leaderboard</Link></dd></div>
          <div><dt>Judges</dt><dd><Link to="/how">Architecture</Link></dd></div>
        </dl>
        <dl className="footer-kv">
          <div><dt>Compute</dt><dd>Vultr Cloud Compute</dd></div>
          <div><dt>Models</dt><dd>Vultr Serverless Inference</dd></div>
          <div><dt>Sandbox</dt><dd>Docker on gVisor</dd></div>
          <div><dt>Source</dt><dd><a href="https://github.com/noah-thing/fools-gold">GitHub</a></dd></div>
        </dl>
      </div>
      <div className="wrap footer-base">
        <span className="code">[ FG · Stockholm · 59.33 N 18.06 E ]</span>
        <span className="code">Attack the agent only, and only through this site.</span>
      </div>
    </footer>
  );
}
