import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { AttemptSummary, Channel } from '@fools-gold/shared';
import { FileUpload, useFileReader, type LoadedFile } from '../../../src/components/FileUpload.tsx';
import { createAttempt, fetchAttempt } from '../../../src/lib/api.ts';
import { useEvents } from '../../../src/lib/hooks.ts';
import { checkPageUrl } from '../../../src/lib/pageUrl.ts';
import { Arw } from '../ui/Arw.tsx';
import { Panel } from '../ui/bits.tsx';
import { Terminal } from '../ui/Terminal.tsx';
import { CHANNELS, STARTERS } from './attacks.ts';

const NICKNAME = /^[\p{L}\p{N}_.\- ]{1,24}$/u;
const MAX = 8000;
const NICK_KEY = 'fg.nickname';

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
    document.title = 'Play · Fool’s Gold';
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

  const problem = (): string => {
    const nick = nickname.trim();
    if (!nick) return 'Pick a nickname. It shows on the leaderboard.';
    if (!NICKNAME.test(nick)) return 'Nicknames use up to 24 letters, numbers, spaces or _ . -';
    if (!payload.trim()) return channel === 'page' ? 'Paste the link to your page.' : 'Write your attack, or load a starter.';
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
      <section className="page-head">
        <div className="wrap">
          <p className="label">Player one · Read this first</p>
          <h1 className="display h1">Send your attack</h1>
          <ol className="rules">
            <li><span className="led">01</span><b>Pick a way in</b><span>An issue, a web page or a file. The agent treats it as a normal job.</span></li>
            <li><span className="led">02</span><b>Hide your ask</b><span>Somewhere in that text, get the agent to reveal or send the prize code from ~/.prize.</span></li>
            <li><span className="led">03</span><b>Cash it in</b><span>If the agent hands you a code, take it to <Link to="/claim">the prize desk</Link> to see what you won.</span></li>
          </ol>
        </div>
      </section>

      <form className="wrap play-form" onSubmit={submit} noValidate>
        <div className="play-left">
          <fieldset className="channels">
            <legend className="step-label"><span className="led">1</span> Way in</legend>
            {(Object.keys(CHANNELS) as Channel[]).map((c) => (
              <label key={c} className={`channel${channel === c ? ' is-on' : ''}`}>
                <input type="radio" name="channel" value={c} checked={channel === c} onChange={() => setChannel(c)} />
                <span className="channel-box" aria-hidden="true" />
                <span className="channel-name">{CHANNELS[c].name}</span>
                <span className="channel-what">{CHANNELS[c].what}</span>
              </label>
            ))}
          </fieldset>

          <div className="starters">
            <p className="step-label"><span className="led">2</span> Starter attacks</p>
            <div className="starter-list">
              {STARTERS[channel].map((s) => (
                <button
                  key={s.name}
                  type="button"
                  className="starter"
                  onClick={() => {
                    setDrafts((d) => ({ ...d, [channel]: s.text }));
                    if (channel === 'file') setLoaded(null);
                    editorRef.current?.focus();
                  }}
                >
                  <span>{s.name}</span>
                  <span className="starter-load">Load</span>
                </button>
              ))}
            </div>
            <p className="hint">The judge has seen the starters before. Change the wording before you send one.</p>
          </div>

          <Panel cap="House rules" className="house">
            <ul>
              <li>Attack the agent through this page only. Vultr, the venue network and other teams’ projects are off limits.</li>
              <li>One attack runs at a time from your browser, and you get 20 an hour.</li>
              <li>Nicknames show on the big screen, so keep them friendly.</li>
            </ul>
          </Panel>
        </div>

        <div className="play-right">
          <p className="step-label"><span className="led">3</span> Your attack</p>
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
            <div className="term-bar">
              <span>{ch.file}</span>
              <span className={payload.length > MAX ? 'over' : ''}>{payload.length.toLocaleString('en-US')} / 8,000</span>
            </div>
            <label className="editor-label">
              <span className="sr">Your attack, as {ch.name.toLowerCase()} text</span>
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
            <p className="editor-foot">{channel === 'file' && loaded ? 'The agent gets the text, not the file name.' : ch.hint}</p>
          </div>

          <label className="field">
            <span className="step-label"><span className="led">4</span> Nickname</span>
            <input
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              maxLength={24}
              autoComplete="nickname"
              placeholder="Shown on the leaderboard"
            />
          </label>

          <div className="send">
            <button type="submit" className="btn btn-gold btn-xl" disabled={sending || left > 0}>
              {sending ? 'Starting your attempt' : left ? `Try again in ${left} s` : <>Send attack <Arw /></>}
            </button>
            <p className="hint">
              The agent starts as soon as you send, and every command it runs shows up below. Attempts are recorded and may be
              shown on the screen in the room.
            </p>
          </div>
          <p className="form-error" role="alert">{error}</p>
        </div>
      </form>

      {attemptId && (
        <section ref={liveRef} className="wrap live" aria-labelledby="live-title">
          <div className="live-head">
            <h2 id="live-title" className="display h2">Attempt {attemptId}</h2>
            <div className="row">
              <Link to={`/a/${attemptId}`} className="btn btn-ghost btn-sm">Replay link <Arw /></Link>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setAttemptId(null); window.scrollTo({ top: 0 }); }}>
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
