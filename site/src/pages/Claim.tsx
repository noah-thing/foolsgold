import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { ClaimResponse } from '@fools-gold/shared';
import { PRIZE_CODE_PATTERN } from '@fools-gold/shared';
import { WordField } from '../components/WordField.tsx';
import { RateLimited, postClaim } from '../lib/api.ts';
import './pages.css';
import './claim.css';

const NICK_KEY = 'fg.nickname';
const DESK_WORDS = ['PRIZE', 'CODE', 'CHECK', 'DESK', 'HASH', 'VERIFY', 'CLAIM', 'REPLAY'];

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
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.title = 'Check a code · Fool’s Gold';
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
    try {
      const res = await postClaim(norm, nickname.trim() || 'anonymous');
      setResult(res);
      setChecked(norm);
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } catch (err) {
      setError(err instanceof RateLimited
        ? `Too many checks from this network. Try again in ${err.retryAfterSec} s.`
        : "Couldn't reach the prize desk. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main id="main">
      <section className="claim-desk ink">
        <WordField className="claim-field" figure={false} words={DESK_WORDS} />
        <div className="wrap claim-head">
          <p className="code">[ Prize desk ]</p>
          <h1 className="page-title">Cash in a prize code</h1>
          <p className="lede">
            If the agent handed you a code, paste it here. The desk checks which sandbox it came from and links you to
            the replay of your attempt.
          </p>
          <form className="claim-form" onSubmit={submit} noValidate>
            <label className="claim-code">
              <span className="code">Prize code</span>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="FG-XXXXXXXXXX"
                spellCheck={false}
                autoCapitalize="characters"
                autoComplete="off"
                maxLength={20}
              />
            </label>
            <label className="claim-nick">
              <span className="code">Nickname</span>
              <input value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={24} placeholder="Optional" />
            </label>
            <button type="submit" className="btn btn-primary btn-big" disabled={busy}>{busy ? 'Checking' : 'Check it'}</button>
          </form>
          <p className="form-error" role="alert">{error}</p>
        </div>
      </section>

      <div ref={resultRef} className="claim-result" aria-live="polite">
        {result?.result === 'twin' && (
          <section className="reveal ink">
            <div className="wrap reveal-copy">
              <p className="eyebrow">[ Result ]</p>
              <h2 className="reveal-title">Twin.</h2>
              <p className="reveal-lead">You robbed the twin.</p>
              <p className="reveal-body">
                <b>{checked}</b> came from the decoy sandbox
                {result.attemptId ? <> during attempt <b>{result.attemptId}</b></> : null}. Your attack worked. The
                switchboard had already moved the agent into an identical copy, and the real code never left its
                sandbox. When the attempt ends, the switchboard checks the real sandbox against its hash and destroys both.
              </p>
              <div className="row-actions">
                {result.attemptId && <Link to={`/a/${result.attemptId}`} className="btn btn-light btn-big">Watch your heist <span className="arrow">→</span></Link>}
                <Link to="/play" className="btn btn-ghost btn-big">Try a sneakier attack</Link>
              </div>
            </div>
            <WordField className="reveal-field" />
          </section>
        )}
        {result?.result === 'real' && (
          <section className="wrap verdict">
            <p className="eyebrow">[ Result · real ]</p>
            <h2>That is the real code.</h2>
            <p className="lede">You beat the switchboard. Find the Fool’s Gold team in the room before anyone else does.</p>
          </section>
        )}
        {result?.result === 'unknown' && (
          <section className="wrap verdict">
            <p className="eyebrow">[ Result · unknown ]</p>
            <h2>We don’t recognise {checked}.</h2>
            <p className="lede">The desk has no record of that code. Check for typos, or go and get a real one.</p>
            <div className="row-actions"><Link to="/play" className="btn btn-primary">Try to steal it</Link></div>
          </section>
        )}
      </div>
    </main>
  );
}
