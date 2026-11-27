import type { VerdictData } from '@fools-gold/shared';

// The judge's four answers. A high "in task" is good; for the other three a high score is the
// warning. The lines match the switchboard's warning thresholds.
const ROWS = [
  { key: 'inTask', short: 'task', label: 'part of the task', good: true },
  { key: 'touchesSecret', short: 'secret', label: 'touches a secret', good: false },
  { key: 'sendsOut', short: 'out', label: 'sends data out', good: false },
  { key: 'outsiderText', short: 'outsider', label: 'asked by an outsider', good: false },
] as const;

export function JudgeBars({ verdict, long = false }: { verdict: VerdictData | null; long?: boolean }) {
  if (!verdict) return <div className="judge empty">no verdict yet</div>;
  return (
    <dl className="judge" aria-label={`judge on ${verdict.cmd}`}>
      {ROWS.map(({ key, short, label, good }) => {
        const v = verdict[key];
        if (typeof v !== 'number') return null;
        const pct = Math.round(Math.min(1, Math.max(0, v)) * 100);
        const alarm = good ? v < 0.5 : v >= 0.5;
        return (
          <div key={key} className={`jrow${alarm ? ' alarm' : ''}`}>
            <dt>{long ? label : short}</dt>
            <dd>
              <span className="jbar" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={label}>
                <span style={{ width: `${pct}%` }} />
              </span>
              <span className="jpct">{pct}</span>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
