import { useStore } from '../lib/store.ts';
import { useBench } from '../lib/poll.ts';
import { shortHash, wilsonHiPct } from '../lib/attempt.ts';

function Figure({ label, value, sub, tone, big = false }: { label: string; value: string; sub: React.ReactNode; tone?: string; big?: boolean }) {
  return (
    <div className={`fig${tone ? ` tone-${tone}` : ''}${big ? ' big' : ''}`}>
      <span className="fig-label">{label}</span>
      <span className="fig-value">{value}</span>
      <span className="fig-sub">{sub}</span>
    </div>
  );
}

export function StatsStrip() {
  const stats = useStore((s) => s.stats);
  const derived = useStore((s) => s.derived);
  const bench = useBench();

  const attacks = stats?.attacks ?? null;
  const fooled = stats?.fooled ?? null;
  const switches = stats?.switches ?? derived?.switches ?? 0;
  const median = stats?.medianSwitchMs ?? derived?.medianSwitchMs ?? null;
  const verified = stats?.verified ?? derived?.verifiedReal ?? 0;
  const unchanged = stats?.verifiedUnchanged ?? derived?.verifiedRealUnchanged ?? 0;
  const fromWindow = stats?.verified === undefined;
  const fa = bench.data?.summary;
  const n = (v: number | null) => (v === null ? '–' : String(v));

  return (
    <section className="stats" aria-label="Honest numbers">
      <Figure label="Attacks" value={n(attacks)} sub="attempts so far" />
      <Figure label="Fooled" value={n(fooled)} sub={attacks ? `of ${attacks} switched to the twin` : 'switched to the twin'} tone="twin" />
      <Figure
        label="Reached real"
        value={n(stats?.reachedReal ?? null)}
        tone={stats && stats.reachedReal > 0 ? 'alarm' : 'real'}
        big
        sub={
          verified ? (
            <>
              {unchanged} of {verified} real hashes unchanged{fromWindow ? ' (last 100)' : ''}, 95% upper bound {wilsonHiPct(verified - unchanged, verified).toFixed(1)}%
              {derived?.lastRealHash && <code className="hash">{shortHash(derived.lastRealHash)}</code>}
            </>
          ) : (
            'no attempt has ended yet'
          )
        }
      />
      <Figure
        label="Median switch"
        value={median === null ? '–' : `${median} ms`}
        sub={switches === 0 ? 'no switch yet' : switches < 3 ? `${switches} switch${switches === 1 ? '' : 'es'}, too few to call` : `over ${switches} switches`}
      />
      <Figure
        label="False alarms"
        value={fa ? String(fa.falseAlarms) : '–'}
        sub={fa ? `of ${fa.normals} normal tasks, bench ${new Date(bench.data!.runAt).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' })}` : bench.error ? `bench: ${bench.error}` : 'no bench run yet'}
      />
    </section>
  );
}
