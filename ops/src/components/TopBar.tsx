import { useNow, useStore, type Conn } from '../lib/store.ts';
import { Chest } from './Chest.tsx';
import { KillSwitch } from './KillSwitch.tsx';

const CONN_WORDS: Record<Conn, string> = {
  connecting: 'connecting',
  live: 'stream open',
  stale: 'stream silent',
  reconnecting: 'reconnecting',
  'signed-out': 'signed out',
};

export function ConnState() {
  const conn = useStore((s) => s.conn);
  const err = useStore((s) => s.connError);
  const last = useStore((s) => s.lastMessageAt);
  const status = useStore((s) => s.status);
  const now = useNow();
  const secs = last ? Math.max(0, Math.round((now - last) / 1000)) : null;
  const upstream = status && !status.reachable ? `, switchboard: ${status.error ?? 'unreachable'}` : '';
  return (
    <span className={`conn conn-${conn}${upstream ? ' upstream-down' : ''}`} role="status">
      <i aria-hidden="true" />
      {CONN_WORDS[conn]}
      {conn === 'live' && secs !== null && `, last update ${secs} s ago`}
      {conn !== 'live' && err && `: ${err}`}
      {upstream}
    </span>
  );
}

export function TopBar({ onStage, onLogout }: { onStage: () => void; onLogout: () => void }) {
  const status = useStore((s) => s.status);
  return (
    <header className="top">
      <div className="brand">
        <Chest open className="brand-chest" />
        <span className="brand-name">Fool's Gold</span>
        <span className="brand-sub">mission control</span>
      </div>
      <div className="top-mid">
        <span className={`game ${status?.killed ? 'paused' : 'open'}`}>{status?.killed ? 'game paused' : 'game open'}</span>
        <ConnState />
      </div>
      <div className="top-act">
        <KillSwitch />
        <button className="pbtn" onClick={onStage} title="Projector view">
          Stage
        </button>
        <button className="pbtn quiet" onClick={onLogout}>
          Sign out
        </button>
      </div>
    </header>
  );
}
