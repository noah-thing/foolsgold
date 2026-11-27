import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Mark } from './Mark.tsx';
import './nav.css';

const LINKS = [
  { to: '/how', label: 'How it works' },
  { to: '/board', label: 'Leaderboard' },
  { to: '/claim', label: 'Check a code' },
];

export function Nav() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);

  return (
    <header className={`nav${open ? ' is-open' : ''}`}>
      <div className="wrap nav-row">
        <Link to="/" className="brand" aria-label="Fool's Gold, home">
          <Mark />
          <span>Fool’s Gold</span>
        </Link>
        <nav aria-label="Main" className="nav-links">
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to}>{l.label}</NavLink>
          ))}
        </nav>
        {pathname !== '/play' && <Link to="/play" className="btn btn-primary nav-cta">Try to steal it</Link>}
        <button
          className="nav-toggle"
          aria-expanded={open}
          aria-controls="nav-menu"
          onClick={() => setOpen((o) => !o)}
        >
          <span className="sr">Menu</span>
          <i /><i />
        </button>
      </div>
      <div id="nav-menu" className="nav-menu" hidden={!open}>
        {LINKS.map((l) => (
          <NavLink key={l.to} to={l.to}>{l.label}</NavLink>
        ))}
        <NavLink to="/play">Try to steal it</NavLink>
      </div>
    </header>
  );
}
