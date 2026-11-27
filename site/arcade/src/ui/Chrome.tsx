import { Link, NavLink } from 'react-router-dom';
import { Mark } from '../art/Icons.tsx';

export function Nav() {
  return (
    <header className="nav">
      <Link to="/" className="brand">
        <Mark size={32} />
        Fool’s Gold
      </Link>
      <nav aria-label="Main" className="nav-links">
        <a href="/#demo">Demo</a>
        <a href="/#how">How it works</a>
        <NavLink to="/board">Leaderboard</NavLink>
        <NavLink to="/claim">Prize desk</NavLink>
      </nav>
      <Link to="/play" className="btn btn-gold btn-small">Try to trick it</Link>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <p>Built at the Vultr Agent Runtime Hackathon in Stockholm, 27 November 2026.</p>
      <p className="footer-links">
        <Link to="/play">Play</Link>
        <Link to="/board">Leaderboard</Link>
        <Link to="/claim">Prize desk</Link>
        <a href="https://github.com/noah-thing/fools-gold">Source</a>
      </p>
    </footer>
  );
}
