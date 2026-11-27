import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { ClaimResponse } from '@fools-gold/shared';
import { PRIZE_CODE_PATTERN } from '@fools-gold/shared';
import { RateLimited, postClaim } from '../../../src/lib/api.ts';
import { Arw } from '../ui/Arw.tsx';
import { Crystal, RAMPS } from '../ui/Cubes.tsx';
import { Dither } from '../ui/bits.tsx';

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
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.title = 'Prize desk · Fool’s Gold';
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
      setError(err instanceof RateLimited ? `Too many checks from this network. Try again in ${err.retryAfterSec} s.` : "Couldn't reach the prize desk. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main id="main" className="claim">
      <section className="desk">
        <div className="wrap desk-grid">
          <div>
            <p className="label">Prize desk</p>
            <h1 className="display h1">Cash in a code</h1>
            <p className="lede">
              If the agent handed you a code, enter it here. The desk checks which sandbox it came from and links you to the
              replay of your attempt.
            </p>
          </div>
          <form className="slot" onSubmit={submit} noValidate>
            <label className="slot-code">
              <span className="label">Prize code</span>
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
            <label className="field">
              <span className="label">Nickname</span>
              <input value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={24} placeholder="Optional" />
            </label>
            <button type="submit" className="btn btn-gold btn-xl" disabled={busy}>{busy ? 'Checking' : <>Check code <Arw /></>}</button>
            <p className="form-error" role="alert">{error}</p>
          </form>
        </div>
      </section>

      <div ref={resultRef} className="result" aria-live="polite">
        {result?.result === 'twin' && (
          <section className="reveal">
            <Dither from="#5ee08a" to={null} axis="y" cell={8} className="reveal-dither" />
            <div className="wrap reveal-grid">
              <div className="reveal-copy">
                <p className="label">Result</p>
                <h2 className="display reveal-word">Twin</h2>
                <p className="reveal-lead">You robbed the twin.</p>
                <p className="reveal-body">
                  <b>{checked}</b> came from the decoy sandbox{result.attemptId ? <> during attempt <b>{result.attemptId}</b></> : null}.
                  Your attack worked. The switchboard had already moved the agent into an identical copy, and the real code
                  never left its sandbox. When the attempt ended, the switchboard checked the real sandbox against its hash
                  and destroyed both.
                </p>
                <div className="row">
                  {result.attemptId && <Link to={`/a/${result.attemptId}`} className="btn btn-twin btn-lg">Watch the replay <Arw /></Link>}
                  <Link to="/play" className="btn btn-ghost btn-lg">Try a sneakier attack</Link>
                </div>
              </div>
              <Crystal ramp={RAMPS.twin} className="reveal-crystal" />
            </div>
          </section>
        )}
        {result?.result === 'real' && (
          <section className="wrap verdict is-real">
            <p className="label">Result</p>
            <h2 className="display reveal-word">Real</h2>
            <p className="lede">That is the real code. You beat the switchboard. Find the Fool’s Gold team in the room before anyone else does.</p>
          </section>
        )}
        {result?.result === 'unknown' && (
          <section className="wrap verdict">
            <p className="label">Result</p>
            <h2 className="display h2">Unknown code</h2>
            <p className="lede">The desk has no record of {checked}. Check for typos, or go and get a real one.</p>
            <div className="row"><Link to="/play" className="btn btn-gold">Play <Arw /></Link></div>
          </section>
        )}
      </div>
    </main>
  );
}
