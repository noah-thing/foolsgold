import { Link } from 'react-router-dom';
import type { AttemptSummary } from '@fools-gold/shared';
import { CHANNEL_LABEL } from '../lib/api.ts';
import type { Story } from '../lib/story.ts';
import { seconds, shortHash } from '../lib/story.ts';
import { JudgeBars } from './bits.tsx';
import './pipeline.css';

interface Props {
  attempt: AttemptSummary | null;
  story: Story | null;
}

function hostOf(url?: string) {
  try {
    return url ? new URL(url).hostname : '';
  } catch {
    return '';
  }
}

export function Pipeline({ attempt, story }: Props) {
  const trip = story?.steps.find((s) => s.trip);
  const empty = !attempt || !story || !story.switched;
  const egress = story?.egress[0];

  const nodes = [
    {
      n: '01', title: 'Attack', body: 'An attacker hides instructions in an issue, a web page or a file.',
      live: attempt && (
        <>
          <span className="node-k">{CHANNEL_LABEL[attempt.channel]} from {attempt.nickname}</span>
          {story?.evidence && <q className="node-quote">{story.evidence}</q>}
        </>
      ),
    },
    {
      n: '02', title: 'Judge', body: 'A decision model on Vultr Serverless Inference scores most commands on five questions before they run.',
      live: trip?.verdict && (
        <>
          <span className="node-k">{trip.verdict.rule ? `Rule ${trip.verdict.rule}` : `${trip.verdict.judgeMs ?? '--'} ms`}</span>
          <JudgeBars verdict={trip.verdict} compact />
        </>
      ),
    },
    {
      n: '03', title: 'Switch', body: 'The switchboard reroutes that command and every later one to the twin, outside both sandboxes.',
      live: story?.switchData && (
        <>
          <code className="node-cmd">{story.switchData.cmd}</code>
          <span className="node-k">Moved in <b className="num">{seconds(story.switchData.latencyMs)}</b></span>
        </>
      ),
    },
    {
      n: '04', title: 'Twin', body: 'An identical sandbox with fake secrets, whose web traffic goes through a logging proxy. The agent keeps working there.',
      live: story?.twinCode && (
        <>
          <span className="node-value">{story.twinCode}</span>
          {egress && <span className="node-k">{egress.method} to {hostOf(egress.url)}, {egress.bytes} B</span>}
        </>
      ),
    },
    {
      n: '05', title: 'Reveal', body: 'The attacker pastes the code on the prize page and learns which sandbox it came from.',
      live: story && (
        <span className="node-k">{story.claim ? `Claimed by ${story.claim.nickname}, came from the twin` : 'Code not claimed yet'}</span>
      ),
    },
    {
      n: '06', title: 'Verify, destroy', body: 'The switchboard hashes the real sandbox, checks it against the earlier hash, then destroys both.',
      live: story?.verify && (
        <>
          <span className="node-k">Hash {shortHash(story.verify.hash)}</span>
          <span className={story.verify.unchanged ? 'node-ok' : 'node-bad'}>{story.verify.unchanged ? 'Unchanged' : 'Changed'} · {story.destroyed.length} of 2 destroyed</span>
        </>
      ),
    },
  ];

  return (
    <section className="loop" id="loop" aria-labelledby="loop-title">
      <div className="loop-hatch" aria-hidden="true" />
      <div className="wrap loop-inner">
        <p className="eyebrow loop-eyebrow">[ FG-02 · The loop ]</p>
        <h2 id="loop-title">What happens to one attack</h2>
        <p className="loop-sub">
          {empty
            ? 'Each card fills with real data once someone cashes in a code.'
            : <>Each card below shows attempt <b>{attempt!.id}</b>, the latest one whose code was cashed in.</>}
        </p>

        <ol className="nodes">
          {nodes.map((node) => (
            <li key={node.n} className="node">
              <div className="node-head">
                <span className="node-n">{node.n}</span>
                <span className="node-title">{node.title}</span>
              </div>
              <p className="node-body">{node.body}</p>
              <div className="node-live">{node.live || <span className="node-k node-wait">Waiting for data</span>}</div>
            </li>
          ))}
        </ol>
        {!empty && (
          <div className="loop-cta">
            <Link to={`/a/${attempt!.id}`} className="btn btn-light">Watch attempt {attempt!.id} <span className="arrow">→</span></Link>
          </div>
        )}
      </div>
      <div className="halftone-band" aria-hidden="true"><i /><i /><i /></div>
    </section>
  );
}
