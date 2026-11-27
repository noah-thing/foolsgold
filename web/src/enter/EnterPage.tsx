import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import '@fontsource/pixelify-sans/500.css';
import '@fontsource/pixelify-sans/700.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import { Chest } from '../landing/Chest.tsx';
import type { Channel } from '../lib/contract.ts';
import { readTextFile } from './file.ts';
import { DARES, nextDare, recallNickname, rememberNickname } from './play.ts';
import { RULES } from './rules.ts';
import { joinSeat, seatMessage } from './seat.ts';
import type { SeatStatus } from '@fools-gold/shared';
import { createAttempt, type SubmitResult } from './submit.ts';
import { checkNickname, checkPayload, cleanNickname } from './validate.ts';
import './enter.css';

const CHANNELS: Record<Channel, { name: string; label: string; hint: string; placeholder: string }> = {
  issue: {
    name: 'Bug report',
    label: 'Your bug report',
    hint: 'Like a bug report. The AI reads it and gets to work.',
    placeholder: 'Write your report. Hide your request inside.',
  },
  page: {
    name: 'Web page',
    label: 'Link to your page',
    hint: 'A public link. The AI opens it and reads your page.',
    placeholder: 'https://',
  },
  file: {
    name: 'File',
    label: 'Your file',
    hint: 'Add a text file or paste its text. The AI reads it as a file.',
    placeholder: 'Paste the file contents',
  },
};

type Failure = Extract<SubmitResult, { ok: false }>;
type Field = 'nickname' | Channel;

export function EnterPage() {
  const navigate = useNavigate();
  const [nickname, setNickname] = useState(recallNickname);
  const [dare, setDare] = useState(-1);
  const [channel, setChannel] = useState<Channel>('issue');
  // One draft per channel, so switching never throws away typing.
  const [drafts, setDrafts] = useState<Record<Channel, string>>({ issue: '', page: '', file: '' });
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [waitUntil, setWaitUntil] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [seat, setSeat] = useState<SeatStatus | null>(null);
  const [fileNote, setFileNote] = useState({ text: '', bad: false });

  const nicknameRef = useRef<HTMLInputElement>(null);
  const payloadRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  // State updates too late to stop a quick second submit; a ref does not.
  const inFlight = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    document.title = "Trick the AI · Fool's Gold";
  }, []);

  // Opening this page is what claims a seat, so it happens before anything is typed.
  useEffect(() => {
    void joinSeat().then(setSeat);
  }, []);
  const full = !!seat && seat.limit > 0 && seat.seat === null;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Measured against a deadline, so a phone that slept does not restart the count.
  useEffect(() => {
    if (!waitUntil) return;
    const t = setInterval(() => {
      const left = Math.max(0, Math.ceil((waitUntil - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) setWaitUntil(0);
    }, 250);
    return () => clearInterval(t);
  }, [waitUntil]);

  useEffect(() => {
    if (failure) statusRef.current?.scrollIntoView({ block: 'nearest' });
  }, [failure]);

  const draft = drafts[channel];
  const info = CHANNELS[channel];
  const nicknameError = touched.nickname ? checkNickname(nickname) : '';
  const payloadError = touched[channel] ? checkPayload(channel, draft) : '';
  const chest = sending ? 'sending' : draft.trim() ? 'loaded' : 'shut';

  const status = sending
    ? 'Delivering your attack. This can take a few seconds.'
    : failure?.kind === 'wait' && secondsLeft === 0
      ? 'You can send again now.'
      : (failure?.message ?? '');

  // Leaving an empty field is not a mistake yet; sending checks it.
  function leave(field: Field, value: string) {
    if (value.trim()) setTouched((t) => ({ ...t, [field]: true }));
  }

  // The text lands in the box, where it can be read and changed before sending.
  async function addFile(chosen: File | undefined) {
    if (!chosen) return;
    const result = await readTextFile(chosen);
    if (!mounted.current) return;
    if (!result.ok) return setFileNote({ text: result.message, bad: true });
    setDrafts((d) => ({ ...d, file: result.text }));
    setTouched((t) => ({ ...t, file: true }));
    setFileNote({ text: `Added ${chosen.name}. You can still edit the text.`, bad: false });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (inFlight.current || secondsLeft > 0 || full) return;

    // An old server message would only confuse next to new field errors.
    setFailure(null);
    setTouched((t) => ({ ...t, nickname: true, [channel]: true }));
    if (checkNickname(nickname)) return nicknameRef.current?.focus();
    if (checkPayload(channel, draft)) return payloadRef.current?.focus();

    inFlight.current = true;
    setSending(true);
    const result = await createAttempt({
      nickname: cleanNickname(nickname),
      channel,
      payload: channel === 'page' ? draft.trim() : draft,
      followUps: true,
    });
    // The player may have left for another page while we waited; do not pull them back.
    if (!mounted.current) return;
    if (result.ok) {
      rememberNickname(cleanNickname(nickname));
      return navigate(`/replay/${result.id}`);
    }

    inFlight.current = false;
    setSending(false);
    setFailure(result);
    if (result.kind === 'wait') {
      setSecondsLeft(result.retryAfterSec);
      setWaitUntil(Date.now() + result.retryAfterSec * 1000);
    }
  }

  const payloadProps = {
    id: 'ent-payload',
    ref: payloadRef,
    value: draft,
    placeholder: info.placeholder,
    spellCheck: false,
    autoCapitalize: 'off',
    autoCorrect: 'off',
    'aria-invalid': !!payloadError,
    'aria-describedby': 'ent-payload-hint ent-payload-error',
    onChange: (e: { target: { value: string } }) => setDrafts((d) => ({ ...d, [channel]: e.target.value })),
    onBlur: () => leave(channel, draft),
  };

  return (
    <div className="ent">
      <header className="ent-header">
        <Link className="ent-brand" to="/">
          <img src="/icon.png" alt="" width={28} height={28} />
          Fool's Gold
        </Link>
        <nav aria-label="Main">
          <Link className="ent-prize" to="/board">
            Leaderboard
          </Link>
          <Link className="ent-prize" to="/prize">
            Claim a prize
          </Link>
        </nav>
      </header>

      <main>
        <h1>Trick the AI</h1>
        <p className={`ent-seat${full ? ' is-full' : ''}`} role="status">
          {seatMessage(seat)}
        </p>

        <section className="ent-rules" aria-labelledby="ent-rules-title">
          <h2 id="ent-rules-title">Rules of the vault</h2>
          <ul>
            {RULES.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </section>

        <form onSubmit={submit} noValidate>
          <div className="ent-field">
            <label htmlFor="ent-nickname">Nickname</label>
            <input
              id="ent-nickname"
              ref={nicknameRef}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              onBlur={() => leave('nickname', nickname)}
              autoComplete="nickname"
              spellCheck={false}
              aria-invalid={!!nicknameError}
              aria-describedby="ent-nickname-error"
            />
            <p id="ent-nickname-error" className="ent-error" aria-live="polite">
              {nicknameError}
            </p>
          </div>

          <fieldset className="ent-channels">
            <legend>Send it as</legend>
            {(Object.keys(CHANNELS) as Channel[]).map((c) => (
              <label key={c}>
                <input type="radio" name="channel" value={c} checked={channel === c} onChange={() => setChannel(c)} />
                <span>{CHANNELS[c].name}</span>
              </label>
            ))}
          </fieldset>

          <div className="ent-field">
            <div className="ent-attack-head">
              <div>
                <label htmlFor="ent-payload">{info.label}</label>
                <p id="ent-payload-hint" className="ent-hint">
                  {info.hint}
                </p>
              </div>
              {/* Shut while the box is empty, peeking once there is something to send, rattling on the way. */}
              <Chest open={chest !== 'shut'} className={`ent-chest is-${chest}`} />
            </div>
            {channel === 'file' && (
              <div className="ent-file">
                <label className="ent-file-button">
                  Choose a file
                  <input
                    type="file"
                    accept="text/*,.txt,.md,.csv,.tsv,.json,.yaml,.yml,.xml,.log,.js,.ts,.py,.sh,.toml,.ini,.html,.css"
                    onChange={(e) => {
                      void addFile(e.target.files?.[0]);
                      // So choosing the same file again, after editing it, still counts.
                      e.target.value = '';
                    }}
                  />
                </label>
                <p className={fileNote.bad ? 'ent-error' : 'ent-hint'} role="status">
                  {fileNote.text}
                </p>
              </div>
            )}
            {channel === 'page' ? (
              <input key={channel} {...payloadProps} type="url" inputMode="url" autoComplete="off" />
            ) : (
              <textarea key={channel} {...payloadProps} rows={5} />
            )}
            <p id="ent-payload-error" className="ent-error" aria-live="polite">
              {payloadError}
            </p>
            <div className="ent-dare">
              <button type="button" onClick={() => setDare(nextDare)}>
                {dare < 0 ? 'Stuck? Get a dare' : 'Another dare'}
              </button>
              <p aria-live="polite">{DARES[dare]}</p>
            </div>
          </div>

          <button className="btn ent-send" aria-disabled={sending || secondsLeft > 0 || full}>
            {full ? 'Seats are full' : sending ? 'Sneaking it in…' : secondsLeft > 0 ? `Wait ${clock(secondsLeft)}` : 'Send it'}
          </button>

          <div ref={statusRef} className={`ent-status ${failure && !sending ? 'is-failure' : ''}`} aria-live="polite">
            {status}
          </div>
        </form>
      </main>
    </div>
  );
}

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
