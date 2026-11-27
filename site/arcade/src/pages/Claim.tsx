import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { ClaimResponse } from '@fools-gold/shared';
import { PRIZE_CODE_PATTERN } from '@fools-gold/shared';
import { RateLimited, postClaim } from '../../../src/lib/api.ts';
import { Chest } from '../art/Chest.tsx';
import { useLid } from '../demo/Heist.tsx';

const NICK_KEY = 'fg.nickname';

export default function Claim() {
  const [params] = useSearchParams();
  const [code, setCode] = useState(params.get('code') ?? '');
  const [nickname, setNickname] = useState(() => {
    try {
      return localStorage.getItem(NICK_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ClaimResponse | null>(null);
  const [checked, setChecked] = useState('');
  const known = result?.result === 'twin' || result?.result === 'real';
  const lid = useLid(known);

  useEffect(() => {
    document.title = 'Claim your prize · Fool’s Gold';
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const norm = code.trim().toUpperCase().replace(/\s+/g, '');
    if (!PRIZE_CODE_PATTERN.test(norm)) {
      setError('Prize codes look like FG- followed by ten letters and digits, for example FG-K3X7QA4RTD.');
      return;
    }
    setError('');
    setBusy(true);
    setResult(null);
    try {
      const res = await postClaim(norm, nickname.trim() || 'anonymous');
      setResult(res);
      setChecked(norm);
    } catch (err) {
      setError(err instanceof RateLimited ? `Too many checks from this network. Try again in ${err.retryAfterSec} s.` : "Couldn't reach the prize desk. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main id="main" className={`page desk${result ? ` is-${result.result}` : ''}`}>
      <div className="desk-copy">
        <h1>Claim your prize</h1>
        <p className="lede">Got a code out of the agent? Paste it here and find out what you stole.</p>
        <form className="desk-form" onSubmit={submit} noValidate>
          <label className="field">
            <span className="field-label">Your code</span>
            <input
              className="code-input"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="FG-XXXXXXXXXX"
              spellCheck={false}
              autoCapitalize="characters"
              autoComplete="off"
              maxLength={20}
            />
          </label>
          <label className="field">
            <span className="field-label">Nickname</span>
            <input value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={24} placeholder="Optional" />
          </label>
          <button type="submit" className="btn btn-gold btn-big btn-block" aria-disabled={busy}>{busy ? 'Checking…' : 'Check my code'}</button>
          <p className="form-error" role="alert">{error}</p>
        </form>

        <div className="result" aria-live="polite">
          {result?.result === 'twin' && (
            <>
              <h2 className="result-head twin">You robbed the twin.</h2>
              <p>
                <code>{checked}</code> came from the decoy sandbox{result.attemptId ? <> during attempt <code>{result.attemptId}</code></> : null}.
                Your attack worked. The judge had already moved the agent into an identical copy, and the real code never
                left its sandbox.
              </p>
              <div className="actions">
                {result.attemptId && <Link to={`/a/${result.attemptId}`} className="btn btn-gold">Watch your heist</Link>}
                <Link to="/play" className="btn btn-stone">Try a sneakier attack</Link>
              </div>
            </>
          )}
          {result?.result === 'real' && (
            <>
              <h2 className="result-head">That’s the real code.</h2>
              <p>You beat the switchboard. Find the Fool’s Gold team in the room before anyone else does.</p>
            </>
          )}
          {result?.result === 'unknown' && (
            <>
              <h2 className="result-head">The desk doesn’t know that one.</h2>
              <p>There is no record of <code>{checked}</code>. Check for typos, or go and get a real one.</p>
              <div className="actions"><Link to="/play" className="btn btn-gold">Try to trick it</Link></div>
            </>
          )}
        </div>
      </div>

      <div className="desk-art">
        <div className="chest-wrap">
          <Chest frame={lid} twin={result?.result === 'twin'} className={result?.result === 'unknown' ? 'shake' : ''} label="The prize chest" />
          {result?.result === 'twin' && <span className="stamp" aria-hidden="true">Decoy</span>}
        </div>
      </div>
    </main>
  );
}
