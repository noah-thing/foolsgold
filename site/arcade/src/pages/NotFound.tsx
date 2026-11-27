import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Arw } from '../ui/Arw.tsx';

export default function NotFound() {
  useEffect(() => {
    document.title = 'Not found · Fool’s Gold';
  }, []);
  return (
    <main id="main" className="wrap page-pad">
      <p className="label">Error 404</p>
      <h1 className="display h1">Wrong door</h1>
      <p className="lede">There is no page at this address. The game is on the play page, and the scores are on the board.</p>
      <div className="row">
        <Link to="/play" className="btn btn-gold">Play <Arw /></Link>
        <Link to="/board" className="btn btn-ghost">Leaderboard</Link>
      </div>
    </main>
  );
}
