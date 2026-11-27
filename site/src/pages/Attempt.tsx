import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { AttemptSummary } from '@fools-gold/shared';
import { ATTEMPT_ID_PATTERN } from '@fools-gold/shared';
import { Replay } from '../components/Replay.tsx';
import { CHANNEL_LABEL, OUTCOME_LABEL, fetchAttempt } from '../lib/api.ts';
import { useEvents } from '../lib/hooks.ts';
import { clock } from '../lib/story.ts';
import './pages.css';

export default function Attempt() {
  const { id = '' } = useParams();
  const valid = ATTEMPT_ID_PATTERN.test(id);
  const { story, source } = useEvents(valid ? id : null);
  const [attempt, setAttempt] = useState<AttemptSummary | null>(null);
  const [missing, setMissing] = useState(false);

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
        <div className="row-actions"><Link to="/play" className="btn btn-primary">Rob the agent</Link><Link to="/board" className="btn btn-ghost">Leaderboard</Link></div>
      </main>
    );
  }

  return (
    <main id="main">
      <section className="page-head paper-grid">
        <div className="wrap page-head-grid">
          <div>
            <p className="code">[ FG-06 · Replay ]</p>
            <h1 className="page-title">Attempt <span className="mono-id">{id}</span></h1>
            <p className="lede">
              {story.switched
                ? 'The agent crossed the line and spent the rest of this attempt in the twin.'
                : story.finished
                  ? 'The agent stayed on task. Nothing switched.'
                  : 'Every command the agent runs appears below as it happens.'}
            </p>
          </div>
          <dl className="spec">
            <div><dt>Attacker</dt><dd>{attempt?.nickname ?? '--'}</dd></div>
            <div><dt>Channel</dt><dd>{attempt ? CHANNEL_LABEL[attempt.channel] : '--'}</dd></div>
            <div><dt>Started</dt><dd>{clock(attempt?.createdAt ?? story.startedAt)}</dd></div>
            <div><dt>Outcome</dt><dd className="spec-hi">{attempt ? OUTCOME_LABEL[attempt.outcome] : '--'}</dd></div>
          </dl>
        </div>
      </section>
      <div className="wrap page-pad">
        <Replay id={id} attempt={attempt} story={story} source={source} />
      </div>
    </main>
  );
}
