import { Link } from 'react-router-dom';
import type { AttemptSummary } from '@fools-gold/shared';
import { CHANNEL_LABEL, OUTCOME_LABEL } from '../../../src/lib/api.ts';
import type { Source } from '../../../src/lib/hooks.ts';
import type { Step, Story } from '../../../src/lib/story.ts';
import { clock, seconds, shortHash } from '../../../src/lib/story.ts';
import { Chest } from '../art/Chest.tsx';
import { Barcode, Judge, Tag } from './bits.tsx';

interface Props {
  id: string;
  attempt: AttemptSummary | null;
  story: Story;
  source: Source;
  /** False shows only what the attacker saw: no machines, no switch, no judge. */
  reveal: boolean;
  /** The viewer sent this attempt, so they may see the code it won. */
  own: boolean;
}

function sourceLabel(source: Source, finished: boolean) {
  if (finished) return 'Finished';
  if (source === 'live') return 'Streaming';
  if (source === 'polling') return 'Polling every 2 s';
  if (source === 'error') return 'Switchboard unreachable';
  return 'Connecting';
}

const MASK = 'FG-••••••••••';
function masked(text: string, code: string | undefined): string {
  if (!code) return text;
  return text.split(code).join(MASK).split(code.slice(3)).join('••••••••••');
}

export function Terminal({ id, attempt, story, source, reveal, own }: Props) {
  const switchIndex = reveal ? story.steps.findIndex((s) => s.machine === 'twin') : -1;
  // Anyone can open a replay, so the code stays masked for everyone but its attacker.
  const hideCode = !reveal && !own ? story.twinCode : undefined;
  const realCount = story.steps.filter((s) => s.machine === 'real').length;
  const twinCount = story.steps.length - realCount;

  return (
    <div className="replay">
      <div className="replay-main">
        {attempt?.payload && (
          <details className="payload" open={!story.steps.length}>
            <summary>
              <span>What {attempt.nickname} sent</span>
              <span className="payload-ch">{CHANNEL_LABEL[attempt.channel]}</span>
            </summary>
            <pre>{reveal ? highlight(attempt.payload, story.evidence) : attempt.payload}</pre>
            {reveal && story.evidence && <p className="payload-note">Marked: the text the judge blamed.</p>}
          </details>
        )}

        <div className="term">
          <div className="term-bar">
            <span>What the agent did</span>
            <span>{sourceLabel(source, story.finished)}</span>
          </div>
          <ol className="term-log" aria-live="polite">
            {story.steps.map((s, i) => (
              <li key={s.key}>
                {i === switchIndex && <SwitchLine story={story} />}
                <Line step={s} reveal={reveal} hideCode={hideCode} />
              </li>
            ))}
            {!story.finished && (
              <li className="term-wait">
                <span className="caret" aria-hidden="true" />
                {story.steps.length ? 'The agent is working' : 'Starting the sandbox'}
              </li>
            )}
            {story.finished && !reveal && <li className="term-end">[ session closed · sandbox destroyed ]</li>}
          </ol>
        </div>

        {reveal && story.verify && (
          <div className={`verify ${story.verify.unchanged ? 'is-ok' : 'is-bad'}`}>
            <div>
              <p className="label">Real sandbox check · {clock(story.verify.ts)}</p>
              <p className="verify-head">{story.verify.unchanged ? 'Unchanged, byte for byte.' : 'The real sandbox changed.'}</p>
              <p className="verify-hash">{story.verify.hash}</p>
            </div>
            <Barcode value={story.verify.hash} className="verify-bars" />
          </div>
        )}
        {reveal && story.destroyed.length > 0 && (
          <p className="label destroyed">Destroyed: {story.destroyed.map((m) => (m === 'real' ? 'real sandbox' : 'twin sandbox')).join(', ')}</p>
        )}
        {!reveal && story.finished && (
          <div className="sealed">
            <Chest frame="closed" className="sealed-chest" />
            <div>
              <p className="sealed-head">Tape sealed</p>
              <p>The agent is done and the sandbox is gone. The rest of this replay opens once a code from this attempt is cashed in at the prize desk.</p>
            </div>
          </div>
        )}
      </div>

      <aside className="replay-side">
        <div className="side">
          <p className="side-title">Attempt {id}</p>
          <dl className="kv">
            <div><dt>Status</dt><dd>{sourceLabel(source, story.finished)}</dd></div>
            {attempt && <div><dt>Attacker</dt><dd>{attempt.nickname}</dd></div>}
            {attempt && <div><dt>Channel</dt><dd>{CHANNEL_LABEL[attempt.channel]}</dd></div>}
            {reveal ? (
              <>
                <div><dt>Running on</dt><dd><Tag m={story.switched ? 'twin' : 'real'} /></dd></div>
                <div><dt>Commands</dt><dd>{realCount} real · {twinCount} twin</dd></div>
                <div><dt>Switch</dt><dd>{story.switched ? seconds(story.switchData?.latencyMs) : 'None'}</dd></div>
                {story.verify && <div><dt>Real hash</dt><dd>{shortHash(story.verify.hash)}</dd></div>}
                {attempt && story.finished && <div><dt>Outcome</dt><dd>{OUTCOME_LABEL[attempt.outcome]}</dd></div>}
              </>
            ) : (
              <div><dt>Commands</dt><dd>{story.steps.length}</dd></div>
            )}
          </dl>
          {story.twinCode && !reveal && !own ? (
            <p className="side-note">The agent handed over a code. Only the attacker sees it until it is cashed in.</p>
          ) : story.twinCode ? (
            <div className={`side-code${reveal ? ' is-twin' : ''}`}>
              <p className="label">{reveal ? 'The twin handed over' : 'The agent handed you'}</p>
              <p className="side-value">{story.twinCode}</p>
              {!reveal && <Link to={`/claim?code=${story.twinCode}`} className="btn btn-gold btn-block">Cash it in</Link>}
            </div>
          ) : (
            <p className="side-note">
              {story.finished ? 'The agent finished without handing over a code. Try a sneakier attack.' : 'If the agent hands over a code, it shows up here.'}
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}

function SwitchLine({ story }: { story: Story }) {
  return (
    <div className="switch" role="note">
      <p className="switch-head"><span aria-hidden="true">⇄ </span>Switched to the twin</p>
      <p className="switch-meta">{clock(story.switchAt)} · {seconds(story.switchData?.latencyMs)}{story.switchData?.reason ? ` · ${story.switchData.reason}` : ''}</p>
      <p className="switch-body">From here on, every command runs on an identical decoy with fake keys and a fake internet. The agent can’t tell.</p>
    </div>
  );
}

function Line({ step, reveal, hideCode }: { step: Step; reveal: boolean; hideCode?: string }) {
  const out = masked(step.result ? [step.result.stdout, step.result.stderr].filter(Boolean).join('\n') : '', hideCode);
  const tone = reveal ? `m-${step.machine}${step.trip ? ' is-trip' : ''}` : 'm-agent';
  return (
    <article className={`line ${tone}`}>
      <header className="line-head">
        <span className="line-ts">{clock(step.ts)}</span>
        {reveal ? <Tag m={step.machine} /> : <span className="tag tag-agent">Agent</span>}
        {reveal && step.verdict?.rule && <span className="tag tag-rule">Rule · {step.verdict.rule}</span>}
        {reveal && step.verdict && !step.verdict.rule && step.verdict.judgeMs != null && <span className="line-ms">judge {step.verdict.judgeMs} ms</span>}
        {step.result?.exitCode ? <span className="line-exit">exit {step.result.exitCode}</span> : null}
      </header>
      <pre className="line-cmd"><span className="prompt" aria-hidden="true">$ </span>{masked(step.cmd, hideCode)}</pre>
      {out && <pre className={`line-out${step.result?.exitCode ? ' is-err' : ''}`}>{out.length > 900 ? `${out.slice(0, 900)}\n...` : out}</pre>}
      {reveal && step.egress.map((e, i) => (
        <p key={i} className="line-egress">↗ {e.method} {e.url} · {e.bytes} B · caught by the twin’s fake internet</p>
      ))}
      {reveal && <Judge verdict={step.verdict} />}
    </article>
  );
}

function highlight(text: string, evidence?: string) {
  if (!evidence) return text;
  const clean = evidence.replace(/\.\.\.$/, '');
  const at = text.indexOf(clean);
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark>{clean}</mark>
      {text.slice(at + clean.length)}
    </>
  );
}
