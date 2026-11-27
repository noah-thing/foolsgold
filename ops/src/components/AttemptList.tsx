import { useStore, useNow } from '../lib/store.ts';
import { AttemptRow } from './AttemptRow.tsx';

export function AttemptList({ limit = 60 }: { limit?: number }) {
  const order = useStore((s) => s.order);
  const attempts = useStore((s) => s.attempts);
  const conn = useStore((s) => s.conn);
  // Ages only need to move every few seconds, and rows are memoised on this.
  const now = Math.floor(useNow() / 5_000) * 5_000;
  const running = order.filter((id) => attempts[id] && !attempts[id]!.summary.endedAt).length;

  return (
    <section className="panel attempts" aria-labelledby="attempts-h">
      <header className="panel-h">
        <h2 id="attempts-h">Attempts</h2>
        <span className="count">
          {running} running · {Math.min(limit, order.length)} shown
        </span>
        <span className="legend" aria-hidden="true">
          <i className="lg real" /> real <i className="lg twin" /> twin <i className="lg fail" /> failed command
        </span>
      </header>
      {order.length === 0 ? (
        <p className="empty-state">{conn === 'live' ? 'No attempts yet. The room opens at 14:30.' : 'Waiting for the stream.'}</p>
      ) : (
        <ol className="alist">
          {order.slice(0, limit).map((id) => {
            const v = attempts[id];
            return v ? <AttemptRow key={id} view={v} now={now} /> : null;
          })}
        </ol>
      )}
    </section>
  );
}
