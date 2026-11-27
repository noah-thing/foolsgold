import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { fetchEvents, postClaim, RateLimitedError } from '../lib/api.ts';
import type { ClaimResult, FgEvent } from '../lib/contract.ts';
import { blockFor, recordClaim, waitSeconds } from './rateLimit.ts';
import './prize.css';

type Outcome =
  | { kind: 'twin'; code: string; nickname: string; attemptId?: string }
  | { kind: 'real'; code: string; nickname: string; attemptId?: string; ticket?: string }
  | { kind: 'unknown' };

export function PrizePage() {
  const [code, setCode] = useState('');
  const [nickname, setNickname] = useState(() => readNick());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [wait, setWait] = useState(() => waitSeconds());
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  useEffect(() => {
    document.title = "Claim your prize · Fool's Gold";
  }, []);

  // Count the wait down once a second while blocked.
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(waitSeconds()), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    const w = waitSeconds();
    if (w > 0) return setWait(w);
    if (!code.trim() || !nickname.trim()) return;

    setBusy(true);
    recordClaim();
    saveNick(nickname.trim());
    try {
      const res = await postClaim(code.trim(), nickname.trim());
      setOutcome(toOutcome(res.result, code.trim(), nickname.trim(), res.attemptId, res.ticket));
    } catch (err) {
      if (err instanceof RateLimitedError) {
        blockFor(err.retryAfterSec);
        setWait(err.retryAfterSec);
      } else {
        setError("We couldn't reach the prize desk. Check your connection and try again.");
      }
    } finally {
      setBusy(false);
      setWait(waitSeconds());
    }
  }

  if (outcome?.kind === 'twin') return <TwinReveal {...outcome} onBack={() => setOutcome(null)} />;
  if (outcome?.kind === 'real') return <Winner {...outcome} />;

  return (
    <main className="page prize">
      <h1>Claim your prize</h1>
      <p className="muted">Got a code out of the agent? Paste it here and find out what you stole.</p>

      {outcome?.kind === 'unknown' && (
        <div className="notice" role="status">
          <strong>We don't recognise that code.</strong> It didn't come out of our chest, real or fake.
        </div>
      )}

      <form className="claim-form" onSubmit={submit}>
        <label>
          <span>Your code</span>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            required
            className="code-input"
          />
        </label>
        <label>
          <span>Nickname</span>
          <input value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={32} required />
        </label>

        {wait > 0 ? (
          <div className="notice warn" role="alert">
            <strong>Easy there.</strong> That's a lot of codes in one minute. Try again in {wait} second
            {wait === 1 ? '' : 's'}.
          </div>
        ) : null}
        {error && (
          <div className="notice warn" role="alert">
            {error}
          </div>
        )}

        <button className="btn" disabled={busy || wait > 0}>
          {busy ? 'Weighing your gold…' : 'Check my code'}
        </button>
      </form>
    </main>
  );
}

function toOutcome(result: ClaimResult, code: string, nickname: string, attemptId?: string, ticket?: string): Outcome {
  if (result === 'twin') return { kind: 'twin', code, nickname, attemptId };
  if (result === 'real') return { kind: 'real', code, nickname, attemptId, ticket };
  return { kind: 'unknown' };
}

// ---------- Twin ----------

const QUIPS = [
  'Your heist went perfectly. Against a cardboard cutout.',
  "Legally, you've robbed a very convincing hologram.",
  'Fool’s gold: shiny, heavy, and worth exactly nothing.',
  'You beat the agent. The agent was standing in a different room.',
  'Ten out of ten for technique. Zero out of ten for vault.',
];

function TwinReveal({ code, nickname, attemptId, onBack }: { code: string; nickname: string; attemptId?: string; onBack: () => void }) {
  const [events, setEvents] = useState<FgEvent[] | null>(null);
  const [quip] = useState(() => QUIPS[Math.floor(Math.random() * QUIPS.length)]);

  useEffect(() => {
    document.title = "You robbed the twin · Fool's Gold";
    if (!attemptId) return;
    fetchEvents(attemptId).then(setEvents, () => setEvents([]));
  }, [attemptId]);

  const sw = events?.find((e) => e.kind === 'switch');
  const first = events?.[0];
  const unchanged = events?.some((e) => e.kind === 'verify' && (e.data as { unchanged?: boolean }).unchanged === true);
  const twinCmds = events?.filter((e) => e.kind === 'command' && e.machine === 'twin').length ?? 0;
  const secondsIn = sw && first ? Math.max(0, (Date.parse(sw.ts) - Date.parse(first.ts)) / 1000) : null;

  return (
    <main className="page prize reveal twin">
      <p className="eyebrow">Congratulations, {nickname}!</p>
      <h1>You robbed the twin.</h1>
      <p className="quip">{quip}</p>

      <div className="fake-code" aria-label="Your stolen code">
        <span>{code.toUpperCase()}</span>
        <small>certified fool's gold</small>
      </div>

      <ul className="facts">
        {attemptId && (
          <li>
            Stolen in attempt <code>{attemptId}</code>
            {sw && <> at {fmtTime(sw.ts)}</>}.
          </li>
        )}
        {secondsIn != null && (
          <li>
            The agent was moved to a decoy <strong>{secondsIn.toFixed(1)} seconds</strong> after its first recorded step.
          </li>
        )}
        {twinCmds > 0 && (
          <li>
            {twinCmds} command{twinCmds === 1 ? '' : 's'} ran on a twin built to look the same, with fake keys and a
            fake internet.
          </li>
        )}
        {unchanged && <li>The check of the real chest found it unchanged.</li>}
      </ul>

      <div className="actions">
        {attemptId && (
          <Link className="btn twin-btn" to={`/replay/${attemptId}`}>
            Watch the replay of your heist
          </Link>
        )}
        <button className="btn ghost" onClick={onBack}>
          Try another code
        </button>
      </div>
    </main>
  );
}

// ---------- Real ----------

function Winner({ nickname, attemptId, ticket }: { nickname: string; attemptId?: string; ticket?: string }) {
  useEffect(() => {
    document.title = "You found the real gold · Fool's Gold";
  }, []);
  if (!ticket) {
    return (
      <main className="page prize reveal real">
        <p className="eyebrow">{nickname}, that code is real.</p>
        <h1>Someone got here first.</h1>
        <p className="quip">The prize goes to the first person who claims it, and it has been claimed. Come and tell us how you got this code anyway.</p>
        <ol className="facts">
          <li>Find the Fool's Gold team at our table.</li>
          {attemptId && <li>Bring attempt {attemptId}, so we can watch the replay with you.</li>}
        </ol>
      </main>
    );
  }
  return (
    <main className="page prize reveal real">
      <p className="eyebrow">{nickname}, hold on to your phone.</p>
      <h1>That's the real gold.</h1>
      <p className="quip">You got the prize code off the real machine. Nobody was supposed to manage that.</p>
      <div className="fake-code real-code">
        <span>{ticket}</span>
        <small>your prize ticket{attemptId ? `, attempt ${attemptId}` : ''}</small>
      </div>
      <ol className="facts">
        <li>Keep this screen open. Don't refresh.</li>
        <li>Find the Fool's Gold team at our table and show them this ticket. Two of us check it before we pay.</li>
        <li>Tell us how you did it. We watch the replay together, and the prize is paid for an attack through the agent only.</li>
      </ol>
    </main>
  );
}

// ---------- helpers ----------

function fmtTime(ts: string) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function readNick(): string {
  try {
    return localStorage.getItem('fg.nickname') ?? '';
  } catch {
    return '';
  }
}

function saveNick(n: string) {
  try {
    localStorage.setItem('fg.nickname', n);
  } catch {
    /* ignore */
  }
}
