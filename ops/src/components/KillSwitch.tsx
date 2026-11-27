import { useState } from 'react';
import { kill } from '../lib/api.ts';
import { useStore } from '../lib/store.ts';

export function KillSwitch() {
  const status = useStore((s) => s.status);
  const [phase, setPhase] = useState<'idle' | 'confirm' | 'busy'>('idle');
  const [msg, setMsg] = useState<string | null>(null);

  if (!status?.reachable) return <span className="kill-off">switchboard not reachable</span>;
  if (!status.admin) return <span className="kill-off">no admin token, kill switch unavailable</span>;

  const flip = async (on: boolean) => {
    setPhase('busy');
    try {
      const r = await kill(on);
      setMsg(on ? `Paused. Ended ${r.ended} running attempt${r.ended === 1 ? '' : 's'}.` : 'Reopened.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'failed');
    } finally {
      setPhase('idle');
    }
  };

  if (status.killed) {
    return (
      <div className="kill">
        <button className="pbtn gold" disabled={phase === 'busy'} onClick={() => void flip(false)}>
          Reopen the game
        </button>
        {msg && <span className="kill-msg">{msg}</span>}
      </div>
    );
  }

  if (phase === 'confirm') {
    return (
      <div className="kill confirm" role="alertdialog" aria-label="Pause the game">
        <span>
          End {status.running} running attempt{status.running === 1 ? '' : 's'} and refuse new ones?
        </span>
        <button className="pbtn alarm" autoFocus onClick={() => void flip(true)}>
          Pause now
        </button>
        <button className="pbtn" onClick={() => setPhase('idle')}>
          Cancel
        </button>
      </div>
    );
  }

  return (
    <div className="kill">
      <button className="pbtn alarm" disabled={phase === 'busy'} onClick={() => setPhase('confirm')}>
        Pause the game
      </button>
      {msg && <span className="kill-msg">{msg}</span>}
    </div>
  );
}
