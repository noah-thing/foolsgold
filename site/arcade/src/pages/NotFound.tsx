import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Chest } from '../art/Chest.tsx';

export default function NotFound() {
  useEffect(() => {
    document.title = 'Not found · Fool’s Gold';
  }, []);
  return (
    <main id="main" className="page narrow lost">
      <Chest frame="closed" className="lost-chest" />
      <h1>Nothing in this room</h1>
      <p className="lede">There is no page at this address. The game is one door over.</p>
      <div className="actions">
        <Link to="/play" className="btn btn-gold">Try to trick it</Link>
        <Link to="/board" className="btn btn-stone">Leaderboard</Link>
      </div>
    </main>
  );
}
