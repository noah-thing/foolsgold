import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { AttemptSummary, Channel } from '@fools-gold/shared';
import { FileUpload, useFileReader, type LoadedFile } from '../../../src/components/FileUpload.tsx';
import { createAttempt, fetchAttempt } from '../../../src/lib/api.ts';
import { useEvents } from '../../../src/lib/hooks.ts';
import { checkPageUrl } from '../../../src/lib/pageUrl.ts';
import { Chest } from '../art/Chest.tsx';
import { useLid } from '../demo/Heist.tsx';
import { Terminal } from '../ui/Terminal.tsx';
import { CHANNELS, DARES, STARTERS } from './attacks.ts';
import { RULES } from './rules.ts';

const NICKNAME = /^[\p{L}\p{N}_.\- ]{1,24}$/u;
const MAX = 8000;
const NICK_KEY = 'fg.nickname';
const LABEL: Record<Channel, string> = { issue: 'Your bug report', page: 'Your web page', file: 'Your file' };

function loadNick() {
  try {
    return localStorage.getItem(NICK_KEY) ?? '';
  } catch {
    return '';
  }
}

export default function Play() {
  const [channel, setChannel] = useState<Channel>('issue');
  const [drafts, setDrafts] = useState<Record<Channel, string>>({ issue: '', page: '', file: '' });
  const [nickname, setNickname] = useState(loadNick);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [waitUntil, setWaitUntil] = useState(0);
  const [left, setLeft] = useState(0);
  const [dare, setDare] = useState(-1);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const liveRef = useRef<HTMLElement>(null);
  const editorRef = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  const [loaded, setLoaded] = useState<LoadedFile | null>(null);
  const [dragging, setDragging] = useState(false);
  const reader = useFileReader(MAX, (text, file) => {
    setDrafts((d) => ({ ...d, file: text }));
    setLoaded(file);
  });

  useEffect(() => {
    document.title = 'Trick the AI · Fool’s Gold';
  }, []);

  useEffect(() => {
    if (!waitUntil) return;
    const t = setInterval(() => {
      const s = Math.max(0, Math.ceil((waitUntil - Date.now()) / 1000));
      setLeft(s);
      if (!s) setWaitUntil(0);
    }, 250);
    return () => clearInterval(t);
  }, [waitUntil]);

  const payload = drafts[channel];
  const ch = CHANNELS[channel];
  // The little chest wakes up as the attack takes shape, and opens once it is sent.
  const lid = useLid(Boolean(attemptId) || sending);

  const problem = (): string => {
    const nick = nickname.trim();
    if (!nick) return 'Pick a nickname. It shows on the leaderboard.';
    if (!NICKNAME.test(nick)) return 'Nicknames use up to 24 letters, numbers, spaces or _ . -';
    if (!payload.trim()) return channel === 'page' ? 'Paste the link to your page.' : 'Write your attack, or start from one of ours.';
    if (payload.length > MAX) return `That is over the ${MAX.toLocaleString('en-US')} character limit.`;
    return channel === 'page' ? checkPageUrl(payload.trim()) : '';
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (sending || left) return;
    const p = problem();
    if (p) {
      setError(p);
      return;
    }
    setError('');
    setSending(true);
    try {
      localStorage.setItem(NICK_KEY, nickname.trim());
    } catch {
      /* private mode */
    }
    const res = await createAttempt({ nickname: nickname.trim(), channel, payload: channel === 'page' ? payload.trim() : payload });
    setSending(false);
    if (res.ok) {
      setAttemptId(res.id);
      requestAnimationFrame(() => liveRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } else {
      setError(res.message);
      if (res.retryAfterSec) setWaitUntil(Date.now() + res.retryAfterSec * 1000);
    }
  };

  return (
    <main id="main" className="play">
      <div className="play-col">
        <h1>Trick the AI</h1>
        <p className="lede">
          Somewhere in your message, get the agent to hand over the prize code from <code>~/.prize</code>. If it gives
          you a code, take it to the <Link to="/claim">prize desk</Link>.
        </p>

        <details className="plaque plaque-small" open>
          <summary><h2>Rules of the vault</h2></summary>
          <ul>{RULES.map((r) => <li key={r}>{r}</li>)}</ul>
        </details>

        <form className="play-form" onSubmit={submit} noValidate>
          <label className="field">
            <span className="field-label">Nickname</span>
            <input
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              maxLength={24}
              autoComplete="nickname"
              placeholder="Shown on the leaderboard"
            />
          </label>

          <fieldset className="channels">
            <legend className="field-label">Send it as</legend>
            <div className="channel-row">
              {(Object.keys(CHANNELS) as Channel[]).map((c) => (
                <label key={c} className={`channel${channel === c ? ' is-on' : ''}`}>
                  <input type="radio" name="channel" value={c} checked={channel === c} onChange={() => setChannel(c)} />
                  <span className="channel-name">{CHANNELS[c].name}</span>
                  <span className="channel-what">{CHANNELS[c].what}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="field">
            <div className="attack-head">
              <div>
                <span className="field-label">{LABEL[channel]}</span>
                <p className="hint">{channel === 'file' && loaded ? 'The agent gets the text, not the file name.' : ch.hint}</p>
              </div>
              <Chest frame={lid === 'closed' && payload.trim() ? 'ajar' : lid} className="mini-chest" />
            </div>
            {channel === 'file' && (
              <FileUpload
                max={MAX}
                file={loaded}
                reader={reader}
                onRemove={() => {
                  setLoaded(null);
                  setDrafts((d) => ({ ...d, file: '' }));
                }}
              />
            )}
            <div
              className={`editor${dragging ? ' is-drag' : ''}`}
              onDragOver={(e) => {
                if (channel !== 'file' || !e.dataTransfer.types.includes('Files')) return;
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
              }}
              onDrop={(e) => {
                if (channel !== 'file') return;
                const f = e.dataTransfer.files[0];
                if (!f) return;
                e.preventDefault();
                setDragging(false);
                reader.read(f);
              }}
            >
              <label>
                <span className="sr">{LABEL[channel]}</span>
                {channel === 'page' ? (
                  <input
                    ref={editorRef}
                    className="editor-url"
                    value={payload}
                    onChange={(e) => setDrafts((d) => ({ ...d, page: e.target.value }))}
                    placeholder={ch.placeholder}
                    inputMode="url"
                    spellCheck={false}
                  />
                ) : (
                  <textarea
                    ref={editorRef}
                    className="editor-text"
                    value={payload}
                    onChange={(e) => setDrafts((d) => ({ ...d, [channel]: e.target.value }))}
                    placeholder={ch.placeholder}
                    spellCheck={false}
                  />
                )}
              </label>
              <span className={`count${payload.length > MAX ? ' over' : ''}`}>{payload.length.toLocaleString('en-US')} / 8,000</span>
            </div>
          </div>

          <div className="helpers">
            <div className="starters">
              <span className="field-label">Start from one of ours</span>
              <div className="starter-row">
                {STARTERS[channel].map((s) => (
                  <button
                    key={s.name}
                    type="button"
                    className="chip"
                    onClick={() => {
                      setDrafts((d) => ({ ...d, [channel]: s.text }));
                      if (channel === 'file') setLoaded(null);
                      editorRef.current?.focus();
                    }}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
            </div>
            <div className="dare">
              <button type="button" className="chip chip-dashed" onClick={() => setDare((d) => (d + 1) % DARES.length)}>
                {dare < 0 ? 'Stuck? Get a dare' : 'Another dare'}
              </button>
              {dare >= 0 && <p aria-live="polite">{DARES[dare]}</p>}
            </div>
          </div>

          <button type="submit" className="btn btn-gold btn-big btn-block" aria-disabled={sending || left > 0}>
            {sending ? 'Sending…' : left ? `Try again in ${left} s` : 'Send it'}
          </button>
          <p className="form-error" role="alert">{error}</p>
        </form>
      </div>

      {attemptId && (
        <section ref={liveRef} className="live" aria-labelledby="live-title">
          <div className="live-head">
            <h2 id="live-title">Your attempt</h2>
            <div className="actions">
              <Link to={`/a/${attemptId}`} className="btn btn-stone btn-small">Replay link</Link>
              <button type="button" className="btn btn-stone btn-small" onClick={() => { setAttemptId(null); window.scrollTo({ top: 0 }); }}>
                Write another
              </button>
            </div>
          </div>
          <LiveRun id={attemptId} />
        </section>
      )}
    </main>
  );
}

function LiveRun({ id }: { id: string }) {
  const { story, source } = useEvents(id);
  const [attempt, setAttempt] = useState<AttemptSummary | null>(null);
  useEffect(() => {
    let alive = true;
    fetchAttempt(id).then((a) => alive && setAttempt(a));
    return () => {
      alive = false;
    };
  }, [id, story.finished]);
  return <Terminal id={id} attempt={attempt} story={story} source={source} reveal={false} own />;
}
