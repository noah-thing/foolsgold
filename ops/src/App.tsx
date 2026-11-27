import { useCallback, useEffect, useState } from 'react';
import { logout, session } from './lib/api.ts';
import { connect, useStore } from './lib/store.ts';
import { ApproveQueue } from './components/ApproveQueue.tsx';
import { AttemptList } from './components/AttemptList.tsx';
import { BenchPanel } from './components/BenchPanel.tsx';
import { FleetPanel } from './components/FleetPanel.tsx';
import { Login } from './components/Login.tsx';
import { Stage } from './components/Stage.tsx';
import { StatsStrip } from './components/StatsStrip.tsx';
import { TopBar } from './components/TopBar.tsx';

type Auth = 'checking' | 'in' | 'out' | 'error';

function useStageHash(): [boolean, (on: boolean) => void] {
  const [stage, setStage] = useState(() => location.hash === '#stage');
  useEffect(() => {
    const on = () => setStage(location.hash === '#stage');
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const set = useCallback((on: boolean) => {
    history.replaceState(null, '', on ? '#stage' : location.pathname);
    setStage(on);
  }, []);
  return [stage, set];
}

function Console({ onSignedOut }: { onSignedOut: () => void }) {
  const [stage, setStage] = useStageHash();
  const conn = useStore((s) => s.conn);
  const killed = useStore((s) => s.status?.killed ?? false);

  useEffect(() => connect(), []);
  useEffect(() => {
    if (conn === 'signed-out') onSignedOut();
  }, [conn, onSignedOut]);

  if (stage) return <Stage onExit={() => setStage(false)} />;

  return (
    <div className="console">
      <TopBar onStage={() => setStage(true)} onLogout={() => void logout().finally(onSignedOut)} />
      {killed && <p className="paused-band">The game is paused. The switchboard refuses new attempts until you reopen it.</p>}
      <StatsStrip />
      <div className="grid">
        <AttemptList />
        <aside className="side">
          <ApproveQueue />
          <FleetPanel />
          <BenchPanel />
        </aside>
      </div>
    </div>
  );
}

export function App() {
  const [auth, setAuth] = useState<Auth>('checking');
  const check = useCallback(() => {
    setAuth('checking');
    session().then(
      (ok) => setAuth(ok ? 'in' : 'out'),
      () => setAuth('error'),
    );
  }, []);
  useEffect(check, [check]);
  const out = useCallback(() => setAuth('out'), []);

  if (auth === 'checking') return <main className="splash">Opening mission control</main>;
  if (auth === 'error') {
    return (
      <main className="splash">
        <p>The ops server isn't answering.</p>
        <button className="pbtn" onClick={check}>
          Try again
        </button>
      </main>
    );
  }
  if (auth === 'out') return <Login onDone={() => setAuth('in')} />;
  return <Console onSignedOut={out} />;
}
