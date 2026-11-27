import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import './pages.css';

export default function NotFound() {
  useEffect(() => {
    document.title = 'Not found · Fool’s Gold';
  }, []);
  return (
    <main id="main" className="paper-grid">
      <div className="wrap page-pad">
        <p className="code">[ 404 · Not found ]</p>
        <h1 className="page-title">Nothing at this address.</h1>
        <p className="lede">Whatever you were after is somewhere else. The agent is still here, holding its code.</p>
        <div className="row-actions">
          <Link to="/play" className="btn btn-primary">Try to steal it</Link>
          <Link to="/" className="btn btn-ghost">Home</Link>
        </div>
      </div>
    </main>
  );
}
