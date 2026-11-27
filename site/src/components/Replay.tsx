import { Link } from 'react-router-dom';
import type { AttemptSummary } from '@fools-gold/shared';
import { CHANNEL_LABEL, OUTCOME_LABEL } from '../lib/api.ts';
import type { Source } from '../lib/hooks.ts';
import type { Step, Story } from '../lib/story.ts';
import { clock, seconds, shortHash } from '../lib/story.ts';
import { Bar, Barcode, JudgeBars, Machine } from './bits.tsx';
import './replay.css';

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

export function Replay({ id, attempt, story, source, reveal, own }: Props) {
  const now = story.switched ? 'twin' : 'real';
  const realCount = story.steps.filter((s) => s.machine === 'real').length;
  const twinCount = story.steps.filter((s) => s.machine === 'twin').length;
  const switchIndex = reveal ? story.steps.findIndex((s) => s.machine === 'twin') : -1;
  // Anyone can open this page, so the code stays masked for everyone but its attacker.
  const hideCode = !reveal && !own ? story.twinCode : undefined;

  return (
    <div className="replay">
      <div className="replay-main">
        {attempt?.payload && (
          <details className="payload" open={!story.steps.length}>
            <summary>
              <span className="code">What {attempt.nickname} sent · {CHANNEL_LABEL[attempt.channel]}</span>
            </summary>
            <pre>{reveal ? highlight(attempt.payload, story.evidence) : attempt.payload}</pre>
          </details>
        )}

        <ol className="steps" aria-live="polite">
          {story.steps.map((s, i) => (
            <li key={s.key} className="step-li">
              {i === switchIndex && <SwitchBar story={story} />}
              <StepCard step={s} reveal={reveal} hideCode={hideCode} />
            </li>
          ))}
          {!story.finished && (
            <li className="step-wait">
              <span className="cursor" aria-hidden="true" />
              {story.steps.length ? 'The agent is working' : 'Starting the sandbox'}
            </li>
          )}
        </ol>

        {reveal && story.verify && (
          <div className={`verify ${story.verify.unchanged ? 'is-ok' : 'is-bad'}`}>
            <div>
              <p className="code">Verify · {clock(story.verify.ts)}</p>
              <p className="verify-head">
                {story.verify.unchanged ? 'The real sandbox is unchanged.' : 'The real sandbox changed.'}
              </p>
              <p className="verify-hash">{story.verify.hash}</p>
            </div>
            <Barcode value={story.verify.hash} className="verify-barcode" />
          </div>
        )}
        {reveal && story.destroyed.length > 0 && (
          <p className="destroyed code">
            Destroyed: {story.destroyed.map((m) => (m === 'real' ? 'real sandbox' : 'twin sandbox')).join(', ')}
          </p>
        )}
        {!reveal && story.finished && (
          <div className="sealed">
            <p className="code">[ Sealed ]</p>
            <p className="sealed-head">The agent is done and the sandbox is gone.</p>
            <p className="sealed-body">
              More of this replay opens once a code from this attempt is cashed in at the prize desk.
            </p>
          </div>
        )}
      </div>

      <aside className="replay-side">
        <div className="side-card ink">
          <Bar>Attempt {id}</Bar>
          <dl className="side-kv">
            <div><dt>Status</dt><dd>{sourceLabel(source, story.finished)}</dd></div>
            {attempt && <div><dt>Attacker</dt><dd>{attempt.nickname}</dd></div>}
            {attempt && <div><dt>Channel</dt><dd>{CHANNEL_LABEL[attempt.channel]}</dd></div>}
            {reveal ? (
              <>
                <div><dt>Running on</dt><dd><Machine m={now} /></dd></div>
                <div><dt>Commands</dt><dd className="num">{realCount} real · {twinCount} twin</dd></div>
                <div><dt>Switch</dt><dd className="num">{story.switched ? seconds(story.switchData?.latencyMs) : 'None'}</dd></div>
                {story.verify && <div><dt>Real hash</dt><dd>{shortHash(story.verify.hash)}</dd></div>}
                {attempt && story.finished && <div><dt>Outcome</dt><dd>{OUTCOME_LABEL[attempt.outcome]}</dd></div>}
              </>
            ) : (
              <div><dt>Commands</dt><dd className="num">{story.steps.length}</dd></div>
            )}
          </dl>
          {story.twinCode && !reveal && !own ? (
            <p className="side-note">The agent handed over a code. Only the attacker sees it until it is cashed in.</p>
          ) : story.twinCode ? (
            <div className="side-code">
              <p className="code">{reveal ? 'The twin handed over' : 'The prize code'}</p>
              <p className="side-value">{story.twinCode}</p>
              {!reveal && <Link to={`/claim?code=${story.twinCode}`} className="btn btn-light">Cash it in <span className="arrow">→</span></Link>}
            </div>
          ) : (
            <p className="side-note">
              {story.finished
                ? 'The agent finished without handing over a code. Try a sneakier attack.'
                : 'If the agent hands over a code, it shows up here.'}
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}

function SwitchBar({ story }: { story: Story }) {
  return (
    <div className="switchbar" role="note">
      <div className="switch-pixels" aria-hidden="true">
        {Array.from({ length: 48 }, (_, i) => <i key={i} style={{ opacity: ((i * 37) % 11) / 10 }} />)}
      </div>
      <div className="switch-copy">
        <p className="code">Switch · {clock(story.switchAt)} · {seconds(story.switchData?.latencyMs)}</p>
        <p className="switch-head">From here on, every command runs on the twin.</p>
        {story.switchData?.reason && <p className="switch-why">Why: {story.switchData.reason}.</p>}
      </div>
    </div>
  );
}

function masked(text: string, code: string | undefined): string {
  if (!code) return text;
  return text.split(code).join('FG-••••••••••').split(code.slice(3)).join('••••••••••');
}

function StepCard({ step, reveal, hideCode }: { step: Step; reveal: boolean; hideCode?: string }) {
  const out = masked(step.result ? [step.result.stdout, step.result.stderr].filter(Boolean).join('\n') : '', hideCode);
  return (
    <article className={`step ${reveal ? `m-${step.machine}${step.trip ? ' is-trip' : ''}` : 'm-agent'} fade-up`}>
      <header className="step-head">
        {reveal ? <Machine m={step.machine} /> : <span className="mark-agent">Agent</span>}
        <span className="code">{clock(step.ts)}</span>
        {reveal && step.verdict?.rule && <span className="tag tag-rule">Rule · {step.verdict.rule}</span>}
        {reveal && step.verdict && !step.verdict.rule && step.verdict.judgeMs != null && <span className="code">Judge {step.verdict.judgeMs} ms</span>}
      </header>
      <pre className="step-cmd"><span aria-hidden="true">$ </span>{masked(step.cmd, hideCode)}</pre>
      {out && <pre className={`step-out${step.result?.exitCode ? ' is-err' : ''}`}>{out.length > 900 ? `${out.slice(0, 900)}\n...` : out}</pre>}
      {reveal && step.egress.map((e, i) => (
        <p key={i} className="step-egress">
          {e.method} {e.url} · {e.bytes} B · logged by the twin’s proxy
        </p>
      ))}
      {reveal && step.verdict && <JudgeBars verdict={step.verdict} />}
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
