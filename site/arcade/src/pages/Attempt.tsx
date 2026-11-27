import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { AttemptSummary } from '@fools-gold/shared';
import { ATTEMPT_ID_PATTERN } from '@fools-gold/shared';
import { CHANNEL_LABEL, fetchAttempt, isMine, publicOutcome } from '../../../src/lib/api.ts';
import { useEvents } from '../../../src/lib/hooks.ts';
import { clock } from '../../../src/lib/story.ts';
import { Arw } from '../ui/Arw.tsx';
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
      <main id="main" className="wrap page-pad">
        <p className="label">No such attempt</p>
        <h1 className="display h1">Not found</h1>
        <p className="lede">We can’t find attempt {id || 'that'}. Attempt ids are six characters, like k3x7qa.</p>
        <div className="row"><Link to="/play" className="btn btn-gold">Play <Arw /></Link><Link to="/board" className="btn btn-ghost">Leaderboard</Link></div>
      </main>
    );
  }

  return (
    <main id="main">
      <section className="page-head">
        <div className="wrap head-grid">
          <div>
            <p className="label">Replay</p>
            <h1 className="display h1">Attempt <span className="gold">{id}</span></h1>
            <p className="lede">
              {!reveal
                ? 'Every command the agent ran, as the attacker saw it. The rest opens once a code from this attempt is cashed in.'
                : story.switched
                  ? 'The agent crossed the line and spent the rest of this attempt in the twin.'
                  : 'The agent stayed on task and never left the real sandbox.'}
            </p>
          </div>
          <dl className="kv head-kv">
            <div><dt>Attacker</dt><dd>{attempt?.nickname ?? '--'}</dd></div>
            <div><dt>Channel</dt><dd>{attempt ? CHANNEL_LABEL[attempt.channel] : '--'}</dd></div>
            <div><dt>Started</dt><dd>{clock(attempt?.createdAt ?? story.startedAt)}</dd></div>
            <div><dt>Outcome</dt><dd className="gold">{attempt ? publicOutcome(attempt) : '--'}</dd></div>
          </dl>
        </div>
      </section>
      <div className="wrap page-pad">
        <Terminal id={id} attempt={attempt} story={story} source={source} reveal={reveal} own={isMine(id)} />
      </div>
    </main>
  );
}
