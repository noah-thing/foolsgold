import { NavLink, Route, Routes, useLocation, useMatch } from 'react-router-dom';
import { BoardPage } from './board/BoardPage.tsx';
import { EnterPage } from './enter/EnterPage.tsx';
import { Landing } from './landing/Landing.tsx';
import { PrizePage } from './prize/PrizePage.tsx';
import { ReplayPage } from './replay/ReplayPage.tsx';

export function App() {
  // The landing, entry and board pages bring their own headers.
  const onLanding = useLocation().pathname === '/';
  const onEnter = useMatch('/enter') !== null;
  const onBoard = useMatch('/board') !== null;
  return (
    <>
      {!onLanding && !onEnter && !onBoard && (
        <nav className="site-nav" aria-label="Main">
          <NavLink to="/" className="brand">
            FOOL'S GOLD
          </NavLink>
          <NavLink to="/prize">Claim a prize</NavLink>
        </nav>
      )}
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/enter" element={<EnterPage />} />
        <Route path="/board" element={<BoardPage />} />
        <Route path="/prize" element={<PrizePage />} />
        <Route path="/replay/:id" element={<ReplayPage />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}

function NotFound() {
  return (
    <main className="page">
      <h1>Fool's Gold</h1>
      <p className="muted">
        This page isn't here yet. <a href="/enter">Attack the agent</a>, or{' '}
        <a href="/prize">check a code on the prize page</a>.
      </p>
    </main>
  );
}
