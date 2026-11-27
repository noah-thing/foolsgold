import { useState, type FormEvent } from 'react';
import { login } from '../lib/api.ts';
import { Chest } from './Chest.tsx';

export function Login({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(password);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'sign in failed');
      setPassword('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login">
      <Chest open={false} className="login-chest" />
      <h1>Mission control</h1>
      <p className="muted">For the people running Fool's Gold. If you came to rob the chest, the game is on the main page.</p>
      <form onSubmit={(e) => void submit(e)}>
        <label htmlFor="pw">Operator password</label>
        <input id="pw" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required autoFocus />
        <button className="pbtn gold" disabled={busy || !password}>
          {busy ? 'Checking' : 'Sign in'}
        </button>
        {error && (
          <p className="note warn" role="alert">
            {error}
          </p>
        )}
      </form>
    </main>
  );
}
