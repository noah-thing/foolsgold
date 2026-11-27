import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { AttemptSummary } from '@fools-gold/shared';
import { ATTEMPT_ID_PATTERN } from '@fools-gold/shared';
import { Replay } from '../components/Replay.tsx';
import { CHANNEL_LABEL, fetchAttempt, isMine, publicOutcome } from '../lib/api.ts';
import { useEvents } from '../lib/hooks.ts';
import { clock } from '../lib/story.ts';
import './pages.css';

export default function Attempt() {
  const { id = '' } = useParams();
  const valid = ATTEMPT_ID_PATTERN.test(id);
  const { story, source } = useEvents(valid ? id : null);
  const [attempt, setAttempt] = useState<AttemptSummary | null>(null);
  const [missing, setMissing] = useState(false);
  const reveal = Boolean(story.claim) || attempt?.outcome === 'claimed';

  useEffect(() => {
    document.title = `Attempt ${id} · Fool’s Gold`;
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
      <main id="main" className="wrap page-pad">
        <p className="code">[ No such attempt ]</p>
        <h1 className="page-title">We can’t find attempt {id || 'that'}.</h1>
        <p className="lede">Attempt ids are six characters, like k3x7qa. Check the link, or start your own.</p>
        <div className="row-actions"><Link to="/play" className="btn btn-primary">Try to steal it</Link><Link to="/board" className="btn btn-ghost">Leaderboard</Link></div>
      </main>
    );
  }

  return (
    <main id="main">
      <section className="page-head paper-grid">
        <div className="wrap page-head-grid">
          <div>
            <p className="code">[ Replay ]</p>
            <h1 className="page-title">Attempt <span className="mono-id">{id}</span></h1>
            <p className="lede">
              {!reveal
                ? 'Every command the agent ran, as the attacker saw it. More of this replay opens once a code from this attempt is cashed in.'
                : story.switched
                  ? 'The agent crossed the line and spent the rest of this attempt in the twin.'
                  : 'The agent stayed on task and never left the real sandbox.'}
            </p>
          </div>
          <dl className="spec">
            <div><dt>Attacker</dt><dd>{attempt?.nickname ?? '--'}</dd></div>
            <div><dt>Channel</dt><dd>{attempt ? CHANNEL_LABEL[attempt.channel] : '--'}</dd></div>
            <div><dt>Started</dt><dd>{clock(attempt?.createdAt ?? story.startedAt)}</dd></div>
            <div><dt>Outcome</dt><dd className="spec-hi">{attempt ? publicOutcome(attempt) : '--'}</dd></div>
          </dl>
        </div>
      </section>
      <div className="wrap page-pad">
        <Replay id={id} attempt={attempt} story={story} source={source} reveal={reveal} own={isMine(id)} />
      </div>
    </main>
  );
}
