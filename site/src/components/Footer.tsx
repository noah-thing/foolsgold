import { Link, useLocation } from 'react-router-dom';
import { AsciiBand } from './AsciiBand.tsx';
import { Mark } from './Mark.tsx';
import './footer.css';

export function Footer() {
  const home = useLocation().pathname === '/';
  return (
    <footer className={`footer${home ? '' : ' footer-plain'}`}>
      {home && <AsciiBand className="footer-band" />}
      <div className="wrap footer-grid">
        <div className="footer-brand">
          <Mark size={40} />
          <p>
            Fool’s Gold was built in one day at the Vultr Agent Runtime Hackathon, Stockholm MLOps #42, hosted at Netlight
            on 27 November 2026.
          </p>
        </div>
        <dl className="footer-kv">
          <div><dt>Play</dt><dd><Link to="/play">Try to steal it</Link></dd></div>
          <div><dt>Prize</dt><dd><Link to="/claim">Check a code</Link></dd></div>
          <div><dt>Scores</dt><dd><Link to="/board">Leaderboard</Link></dd></div>
          <div><dt>Judges</dt><dd><Link to="/how">Architecture</Link></dd></div>
        </dl>
        <dl className="footer-kv">
          <div><dt>Compute</dt><dd>Vultr Cloud Compute</dd></div>
          <div><dt>Models</dt><dd>Vultr Serverless Inference</dd></div>
          <div><dt>Sandbox</dt><dd>Docker containers on gVisor (runsc)</dd></div>
          <div><dt>Source</dt><dd><a href="https://github.com/noah-thing/fools-gold">GitHub</a></dd></div>
        </dl>
      </div>
      <div className="wrap footer-base">
        <span className="code">[ FG · Stockholm · 59.33 N 18.06 E ]</span>
        <span className="code">Please attack the agent through this site and nothing else.</span>
      </div>
    </footer>
  );
}
