import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import { Footer, Nav } from './ui/Chrome.tsx';
import Landing from './pages/Landing.tsx';

const Play = lazy(() => import('./pages/Play.tsx'));
const Attempt = lazy(() => import('./pages/Attempt.tsx'));
const Claim = lazy(() => import('./pages/Claim.tsx'));
const Board = lazy(() => import('./pages/Board.tsx'));
const NotFound = lazy(() => import('./pages/NotFound.tsx'));
const Sprites = lazy(() => import('./art/Sprites.tsx'));

export function App() {
  const { pathname, hash } = useLocation();
  const [params] = useSearchParams();
  const stage = pathname === '/board' && params.get('stage') === '1';

  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      {!stage && <Nav />}
      <Suspense fallback={<main id="main" className="loading" />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/play" element={<Play />} />
          <Route path="/enter" element={<Navigate to="/play" replace />} />
          <Route path="/a/:id" element={<Attempt />} />
          <Route path="/replay/:id" element={<ReplayRedirect />} />
          <Route path="/claim" element={<Claim />} />
          <Route path="/prize" element={<Navigate to="/claim" replace />} />
          <Route path="/board" element={<Board />} />
          {import.meta.env.DEV && <Route path="/_sprites" element={<Sprites />} />}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      {!stage && <Footer />}
    </>
  );
}

// web/ links replays as /replay/:id, so old links and QR codes keep working.
function ReplayRedirect() {
  const id = useLocation().pathname.split('/').pop() ?? '';
  return <Navigate to={`/a/${id}`} replace />;
}
