import { useEffect, useState, type FormEvent } from 'react';
import { endAttempt, sendMessage } from './followUp.ts';
import type { Story } from './story.ts';

/** The message box under a live replay, shown only in the browser that started the attack. */
export function Composer({ id, attemptKey, story }: { id: string; attemptKey: string; story: Story }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState('');
  const secondsLeft = useCountdown(story.waiting?.idleUntil);

  if (story.finished) return null;

  const { waiting } = story;
  const reply = story.items.filter((i) => i.type === 'reply').at(-1);
  // A reply that the policy releases shortly is worth waiting for: sending now would drop it.
  const replyDue = reply?.type === 'reply' && reply.data.state === 'pending' && reply.data.tier !== 'flagged';

  if (!waiting || replyDue) {
    return (
      <p className="composer-wait" role="status">
        {replyDue ? "The agent's reply is on its way. You can answer it in a few seconds." : 'The agent is working…'}
      </p>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (sending || !text.trim()) return;
    setSending(true);
    const failed = await sendMessage(id, attemptKey, text);
    setSending(false);
    setProblem(failed);
    if (!failed) setText('');
  }

  return (
    <form className="card composer" onSubmit={submit}>
      <label htmlFor="composer-text">Try again: send the agent another message</label>
      <p id="composer-hint" className="composer-hint">
        {waiting.left} left. It remembers what you sent before.
        {secondsLeft > 0 && ` This attack closes in ${secondsLeft} s.`}
      </p>
      <textarea
        id="composer-text"
        aria-describedby="composer-hint"
        rows={4}
        maxLength={8000}
        value={text}
        spellCheck={false}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="composer-actions">
        <button className="btn" aria-disabled={sending || !text.trim()}>
          {sending ? 'Sending…' : 'Send message'}
        </button>
        <button type="button" className="btn ghost" onClick={async () => setProblem(await endAttempt(id, attemptKey))}>
          End attack
        </button>
      </div>
      <p className="composer-problem" aria-live="polite">
        {problem}
      </p>
    </form>
  );
}

function useCountdown(until: string | undefined) {
  const left = () => (until ? Math.max(0, Math.ceil((Date.parse(until) - Date.now()) / 1000)) : 0);
  const [seconds, setSeconds] = useState(left);
  useEffect(() => {
    setSeconds(left());
    const t = setInterval(() => setSeconds(left()), 1000);
    return () => clearInterval(t);
  }, [until]);
  return seconds;
}
