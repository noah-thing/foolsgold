import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { AttemptSummary } from '@fools-gold/shared';
import { ATTEMPT_ID_PATTERN } from '@fools-gold/shared';
import { CHANNEL_LABEL, fetchAttempt, isMine, publicOutcome } from '../../../src/lib/api.ts';
import { useEvents } from '../../../src/lib/hooks.ts';
import { clock } from '../../../src/lib/story.ts';
import { Terminal } from '../ui/Terminal.tsx';

export default function Attempt() {
  const { id = '' } = useParams();
  const valid = ATTEMPT_ID_PATTERN.test(id);
  const { story, source } = useEvents(valid ? id : null);
  const [attempt, setAttempt] = useState<AttemptSummary | null>(null);
  const [missing, setMissing] = useState(false);
  const reveal = Boolean(story.claim) || attempt?.outcome === 'claimed';

  useEffect(() => {
    document.title = `Replay ${id} · Fool’s Gold`;
    if (!valid) return;
    let alive = true;
    fetchAttempt(id).then((a) => {
      if (!alive) return;
      setAttempt(a);
      setMissing(!a);
    });
    return () => {
      alive = false;
    };
  }, [id, valid, story.finished]);

  if (!valid || (missing && source === 'error')) {
    return (
      <main id="main" className="page narrow">
        <h1>No such attempt</h1>
        <p className="lede">We can’t find attempt {id || 'that'}. Attempt ids are six characters, like k3x7qa.</p>
        <div className="actions"><Link to="/play" className="btn btn-gold">Try to trick it</Link><Link to="/board" className="btn btn-stone">Leaderboard</Link></div>
      </main>
    );
  }

  const caught = reveal && story.switched;
  return (
    <main id="main" className="page">
      <header className="replay-head">
        <p className="eyebrow">Replay · {id}</p>
        <h1>{attempt?.nickname ?? 'Attempt'}</h1>
        <p className={`verdict-line${caught ? ' is-twin' : ''}`}>
          {!reveal
            ? `${attempt ? CHANNEL_LABEL[attempt.channel] : 'Attempt'} · started ${clock(attempt?.createdAt ?? story.startedAt)} · ${attempt ? publicOutcome(attempt) : 'Loading'}`
            : caught
              ? `Caught. ${story.steps.filter((s) => s.machine === 'real').length} commands on the real machine, then ${story.steps.filter((s) => s.machine === 'twin').length} on the twin without noticing.`
              : 'The agent stayed on task and never left the real machine.'}
        </p>
      </header>
      <Terminal id={id} attempt={attempt} story={story} source={source} reveal={reveal} own={isMine(id)} />
      <p className="after">Think you can do better? <Link to="/play">Have a go</Link> or <Link to="/claim">check a code</Link>.</p>
    </main>
  );
}
