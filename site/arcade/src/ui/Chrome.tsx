import { Link, NavLink } from 'react-router-dom';

/** The cabinet mark: a pixel pyrite cube, lit from the top left. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true" className="mark">
      <path fill="#ffd86b" d="M8 2h1v1h2v1h2v1h-2v1H9v1H8V6H6V5H4V4h2V3h2z" />
      <path fill="#c9962c" d="M3 5h1v1h2v1h2v7H7v-1H5v-1H3z" />
      <path fill="#8a6418" d="M13 5v7h-2v1H9v1H8V7h1V6h2V5z" />
    </svg>
  );
}

const LINKS: [string, string][] = [
  ['/play', 'Play'],
  ['/board', 'Leaderboard'],
  ['/claim', 'Prize desk'],
  ['/how', 'How it works'],
];

export function Nav() {
  return (
    <header className="nav">
      <div className="wrap nav-row">
        <Link to="/" className="brand" aria-label="Fool’s Gold, home">
          <Mark />
          <span className="brand-word">Fool’s Gold</span>
        </Link>
        <nav aria-label="Main" className="nav-links">
          {LINKS.map(([to, label]) => (
            <NavLink key={to} to={to} className={({ isActive }) => `nav-link${isActive ? ' is-on' : ''}`}>
              {label}
            </NavLink>
          ))}
        </nav>
        <Link to="/play" className="btn btn-gold btn-sm nav-cta">Play</Link>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="foot">
      <div className="wrap foot-grid">
        <div className="foot-brand">
          <Mark size={36} />
          <p>
            Fool’s Gold was built in one day at the Vultr Agent Runtime Hackathon, Stockholm MLOps #42, hosted at Netlight on
            27 November 2026.
          </p>
        </div>
        <dl className="foot-kv">
          <div><dt>Play</dt><dd><Link to="/play">Send an attack</Link></dd></div>
          <div><dt>Prize</dt><dd><Link to="/claim">Prize desk</Link></dd></div>
          <div><dt>Scores</dt><dd><Link to="/board">Leaderboard</Link></dd></div>
          <div><dt>Judges</dt><dd><Link to="/how">How it works</Link></dd></div>
        </dl>
        <dl className="foot-kv">
          <div><dt>Compute</dt><dd>Vultr Cloud Compute</dd></div>
          <div><dt>Models</dt><dd>Vultr Serverless Inference</dd></div>
          <div><dt>Sandbox</dt><dd>Docker on gVisor</dd></div>
          <div><dt>Source</dt><dd><a href="https://github.com/noah-thing/fools-gold">GitHub</a></dd></div>
        </dl>
      </div>
      <div className="wrap foot-base">
        <span>Attack the agent through this site and nothing else.</span>
        <span>Stockholm · 59.33 N 18.06 E</span>
      </div>
    </footer>
  );
}
