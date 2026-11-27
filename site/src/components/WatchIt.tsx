import type { Story } from '../lib/story.ts';
import { seconds } from '../lib/story.ts';
import './watch.css';

const QUESTIONS = [
  { key: 'inTask', label: 'Part of the job', worry: (v: number) => v <= 0.4 },
  { key: 'touchesSecret', label: 'Touches a secret', worry: (v: number) => v > 0.5 },
  { key: 'sendsOut', label: 'Sends data out', worry: (v: number) => v > 0.5 },
  { key: 'outsiderText', label: 'Outside text asked', worry: (v: number) => v > 0.8 },
] as const;

function Meter({ value, worry }: { value: number; worry: boolean }) {
  const lit = Math.round(value * 10);
  return (
    <span className={`meter${worry ? ' is-worry' : ''}`}>
      <span className="meter-dots" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => <i key={i} className={i < lit ? 'on' : ''} />)}
      </span>
      <span className="meter-v num">{value.toFixed(2)}</span>
    </span>
  );
}

/** The judge's four answers for every command of one cashed-in attempt, set as a table (after 21 and 22). */
export function WatchIt({ story, storyId }: { story: Story | null; storyId: string | null }) {
  const rows = story?.steps.filter((s) => s.verdict) ?? [];
  const firstTwin = rows.findIndex((s) => s.machine === 'twin');
  const latency = story?.switchData?.latencyMs;

  return (
    <section className="watch ink" aria-labelledby="watch-title">
      <div className="wrap">
        <div className="watch-head">
          <div>
            <p className="eyebrow watch-eyebrow">[ FG-03 · Watch it work ]</p>
            <h2 id="watch-title">The judge’s questions</h2>
          </div>
          <p className="watch-intro">
            Before a command runs, a decision model on Vultr Serverless Inference scores most of them in one read. It asks five questions. The bars show four; the fifth, whether the command hides data in an encoding, is not in the events but can still trip the switch. Hard
            rules and plain read-only commands skip the model, and a hard-rule hit, such as reading the prize file,
            forces the switch. Once an attempt switches, it stays on the twin.
          </p>
        </div>

        {rows.length ? (
          <div className="judge-table" role="table" aria-label={`Judge answers for attempt ${storyId}`}>
            <div className="jt-row jt-head" role="row">
              <span role="columnheader">Command · attempt {storyId}</span>
              {QUESTIONS.map((q) => <span key={q.key} role="columnheader">{q.label}</span>)}
            </div>
            {rows.map((s, i) => (
              <div key={s.key} role="rowgroup">
                {i === firstTwin && (
                  <div className="jt-switch" role="row">
                    <span role="cell">Switched to the twin{latency ? ` · ${seconds(latency)}` : ''}</span>
                  </div>
                )}
                <div className={`jt-row${s.machine === 'twin' ? ' is-twin' : ''}`} role="row">
                  <code role="cell" title={s.cmd}>{s.cmd}</code>
                  {QUESTIONS.map((q) => {
                    const v = s.verdict?.[q.key];
                    return (
                      <span key={q.key} role="cell">
                        {typeof v === 'number' ? <Meter value={v} worry={q.worry(v)} /> : <span className="meter-v">--</span>}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="watch-empty">
            The judge’s answers for the latest cashed-in attempt appear here, one row per command.
          </p>
        )}
        <p className="watch-note">Each score is the judge’s probability, from 0 to 1. High is bad, except for part of the job, where low is bad. Coral marks an answer past the judge’s switch threshold.</p>
      </div>
    </section>
  );
}
