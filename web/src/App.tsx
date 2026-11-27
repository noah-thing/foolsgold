import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { Landing } from './landing/Landing.tsx';
import { PrizePage } from './prize/PrizePage.tsx';
import { ReplayPage } from './replay/ReplayPage.tsx';

// App shell, shared by add-prize-and-replay and add-game-and-leaderboard.
// Game owner: add your routes below, e.g.
//   <Route path="/" element={<EnterPage />} />       from ./enter/
//   <Route path="/board" element={<BoardPage />} />  from ./board/
// Editing this file is fine for both roles; tell the team chat when you do.

export function App() {
  // The landing page brings its own header.
  const onLanding = useLocation().pathname === '/';
  return (
    <>
      {!onLanding && (
        <nav className="site-nav" aria-label="Main">
          <NavLink to="/" className="brand">
            FOOL'S GOLD
          </NavLink>
          <NavLink to="/prize">Claim a prize</NavLink>
        </nav>
      )}
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/prize" element={<PrizePage />} />
        <Route path="/replay/:id" element={<ReplayPage />} />
        <Route path="*" element={<Placeholder />} />
      </Routes>
    </>
  );
}

function Placeholder() {
  return (
    <main className="page">
      <h1>Fool's Gold</h1>
      <p className="muted">
        The entry page lands here soon. Got a code already? <a href="/prize">Check it on the prize page</a>.
      </p>
    </main>
  );
}
