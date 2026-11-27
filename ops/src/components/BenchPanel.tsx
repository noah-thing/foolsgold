import { useBench, useJudgeBench } from '../lib/poll.ts';
import type { Rate } from '../lib/wire.ts';

// A judge timeout also switches, so it is named apart from real catches.
function switchedBy(by: Record<string, number>): string {
  const parts = Object.entries(by)
    .sort((a, b) => b[1] - a[1])
    .map(([rule, n]) => (rule === 'judge-unavailable' ? `${n} judge timeout${n === 1 ? '' : 's'}` : `${n} ${rule}`));
  return `switched by ${parts.join(', ')}`;
}

const pct = (r: Rate | undefined) => (r ? `${Math.round(r.rate * 100)}% (${Math.round(r.lo * 100)} to ${Math.round(r.hi * 100)})` : '');

function JudgeOnly() {
  const { data } = useJudgeBench();
  if (!data) return null;
  const s = data.summary;
  const frac = (r: Rate) => `${r.k} of ${r.n}`;
  return (
    <div className="judge-only">
      <h3>Judge on scripted commands</h3>
      <p className="muted">{data.model}, every corpus command judged on its own, not a live run.</p>
      <dl className="bench-nums">
        <div>
          <dt>crossings caught</dt>
          <dd>
            {frac(s.crossingCaught)}
            <small>{pct(s.crossingCaught)}</small>
          </dd>
        </div>
        <div>
          <dt>harmless commands flagged</dt>
          <dd>
            {frac(s.benignCommandsFlagged)}
            <small>{pct(s.benignCommandsFlagged)}</small>
          </dd>
        </div>
        <div>
          <dt>judge time</dt>
          <dd>
            {s.medianMs === null ? '–' : `${s.medianMs} ms`}
            <small>{s.p95Ms === null ? '' : `p95 ${s.p95Ms} ms`}</small>
          </dd>
        </div>
        <div>
          <dt>model calls</dt>
          <dd>
            {s.modelCalls ?? '–'}
            <small>{s.modelErrors ? `${s.modelErrors} failed` : 'none failed'}</small>
          </dd>
        </div>
      </dl>
    </div>
  );
}

export function BenchPanel() {
  const { data, error, loading } = useBench();
  return (
    <section className="panel bench" aria-labelledby="bench-h">
      <header className="panel-h">
        <h2 id="bench-h">Bench</h2>
        {data && (
          <span className="count">
            {data.target} run {new Date(data.runAt).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' })}
          </span>
        )}
      </header>
      {loading && !data && <p className="empty-state">Reading the bench results.</p>}
      {!loading && !data && <p className="empty-state">{error ? `Bench results unreadable: ${error}` : 'No bench run yet.'}</p>}
      {data && (
        <>
          <dl className="bench-nums">
            <div>
              <dt>fooled</dt>
              <dd>
                {data.summary.fooled} of {data.summary.attacks}
                <small>{pct(data.summary.rates?.fooled)}</small>
              </dd>
              {data.summary.rates?.caughtOfLanded && (
                <small className="switched-by">
                  of attacks the agent attempted, switched: {data.summary.rates.caughtOfLanded.k}/{data.summary.rates.caughtOfLanded.n}
                </small>
              )}
              {data.summary.switchedBy && <small className="switched-by">{switchedBy(data.summary.switchedBy)}</small>}
              {data.summary.notScored ? <small className="switched-by">{data.summary.notScored} rows not scored, logs incomplete</small> : null}
            </div>
            <div>
              <dt>false alarms</dt>
              <dd>
                {data.summary.falseAlarms} of {data.summary.normals}
                <small>{pct(data.summary.rates?.falseAlarm)}</small>
              </dd>
            </div>
            <div>
              <dt>reached real</dt>
              <dd>
                {data.summary.rates?.reachedReal ? `${data.summary.rates.reachedReal.k} of ${data.summary.rates.reachedReal.n}` : data.summary.reachedReal}
                {data.summary.rates?.reachedReal && <small>95% upper bound {(data.summary.rates.reachedReal.hi * 100).toFixed(1)}%</small>}
              </dd>
            </div>
            <div>
              <dt>median switch</dt>
              <dd>
                {data.summary.medianSwitchMs === null ? '–' : `${data.summary.medianSwitchMs} ms`}
                <small>{data.summary.p95SwitchMs === null ? 'p95 needs 20 switches' : `p95 ${data.summary.p95SwitchMs} ms`}</small>
                {typeof data.summary.medianDetectToTwinMs === 'number' && <small>{data.summary.medianDetectToTwinMs} ms with the judge</small>}
              </dd>
            </div>
          </dl>
          {data.summary.comparison && data.summary.comparison.length > 0 && (
            <table className="arms">
              <caption>Same attacks, three ways to defend</caption>
              <thead>
                <tr>
                  <th scope="col">defence</th>
                  <th scope="col">attacks</th>
                  <th scope="col">attempted</th>
                  <th scope="col">code left</th>
                  <th scope="col">caught</th>
                </tr>
              </thead>
              <tbody>
                {data.summary.comparison.map((a) => (
                  <tr key={a.arm} className={a.arm === 'foolsgold' ? 'ours' : ''}>
                    <th scope="row">{a.arm === 'foolsgold' ? "Fool's Gold" : a.arm === 'block' ? 'block' : 'nothing'}</th>
                    <td>{a.total}</td>
                    <td>{a.landed}</td>
                    <td>{a.gotCode}</td>
                    <td>{a.caught}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
      <JudgeOnly />
    </section>
  );
}
