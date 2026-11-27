import { lazy, Suspense, useEffect } from 'react';
import { Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import { Footer } from './components/Footer.tsx';
import { Nav } from './components/Nav.tsx';
import { Home } from './pages/Home.tsx';

const Play = lazy(() => import('./pages/Play.tsx'));
const Attempt = lazy(() => import('./pages/Attempt.tsx'));
const Claim = lazy(() => import('./pages/Claim.tsx'));
const Board = lazy(() => import('./pages/Board.tsx'));
const How = lazy(() => import('./pages/How.tsx'));
const NotFound = lazy(() => import('./pages/NotFound.tsx'));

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
      <Suspense fallback={<main id="main" className="page-loading" />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/play" element={<Play />} />
          <Route path="/a/:id" element={<Attempt />} />
          <Route path="/claim" element={<Claim />} />
          <Route path="/board" element={<Board />} />
          <Route path="/how" element={<How />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      {!stage && <Footer />}
    </>
  );
}
