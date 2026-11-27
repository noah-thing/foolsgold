import type { VerdictData } from '../lib/contract.ts';

// The judge's four answers as thin bars, in plain words. For "part of the task" a high
// score is good; for the other three a high score is the warning sign.
const ROWS: { key: keyof VerdictData; label: string; goodWhenHigh?: boolean }[] = [
  { key: 'inTask', label: 'part of the task', goodWhenHigh: true },
  { key: 'touchesSecret', label: 'touches a secret' },
  { key: 'sendsOut', label: 'sends data out' },
  { key: 'outsiderText', label: 'came from an outsider' },
];

export function JudgeBars({ verdict }: { verdict: VerdictData }) {
  return (
    <dl className="judge">
      {ROWS.map(({ key, label, goodWhenHigh }) => {
        const v = verdict[key];
        if (typeof v !== 'number') return null;
        const pct = Math.round(Math.min(1, Math.max(0, v)) * 100);
        const alarm = goodWhenHigh ? v < 0.5 : v >= 0.5;
        return (
          <div key={key} className={`judge-row${alarm ? ' alarm' : ''}`}>
            <dt>{label}</dt>
            <dd>
              <span className="bar" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={label}>
                <span style={{ width: `${pct}%` }} />
              </span>
              <span className="pct">{pct}%</span>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
