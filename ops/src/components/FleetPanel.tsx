import { useFleet } from '../lib/poll.ts';
import { useStore } from '../lib/store.ts';
import type { FleetInstance } from '../lib/wire.ts';

export const usd = (v: number | null | undefined, digits = 2) => (v === null || v === undefined ? '–' : `$${v.toFixed(digits)}`);
const clock = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('sv-SE') : '');
const REGIONS: Record<string, string> = { sto: 'Stockholm', ams: 'Amsterdam', fra: 'Frankfurt', lhr: 'London', cdg: 'Paris', waw: 'Warsaw', ewr: 'New Jersey' };

function Machine({ m }: { m: FleetInstance }) {
  const up = m.status === 'active' && m.power === 'running';
  return (
    <li className={`machine${up ? ' up' : ''}`}>
      <span className="rack" aria-hidden="true">
        {Array.from({ length: Math.min(8, m.vcpus) }, (_, i) => (
          <i key={i} />
        ))}
      </span>
      <span className="m-name">{m.label}</span>
      <span className="m-spec">
        {m.vcpus} vCPU · {Math.round(m.ramMb / 1024)} GB · {REGIONS[m.region] ?? m.region}
      </span>
      <span className="m-state">{up ? 'running' : `${m.status}, ${m.power}`}</span>
      <span className="m-cost">{m.hourlyUsd === null ? '' : `${usd(m.hourlyUsd, 3)}/h`}</span>
    </li>
  );
}

export function Pairs() {
  const status = useStore((s) => s.status);
  const stats = useStore((s) => s.stats);
  const derived = useStore((s) => s.derived);
  const sb = status?.sandboxes;
  const live = sb?.live ?? status?.running ?? 0;
  const warm = sb?.warm ?? 0;
  return (
    <div className="pairs">
      <div className="pair-row" aria-label={`${live} live pairs, ${warm} warm`}>
        {Array.from({ length: Math.min(24, live) }, (_, i) => (
          <span key={`l${i}`} className="pair live">
            <i className="r" />
            <i className="t" />
          </span>
        ))}
        {Array.from({ length: Math.min(12, warm) }, (_, i) => (
          <span key={`w${i}`} className="pair warm">
            <i className="r" />
            <i className="t" />
          </span>
        ))}
      </div>
      <p className="pair-words">
        {live} pair{live === 1 ? '' : 's'} live, {warm} warm in the pool{sb && !sb.ok ? ', sandbox host unhealthy' : ''}.{' '}
        {stats ? `${stats.sandboxes} sandboxes created` : ''}
        {derived ? `, ${derived.destroyed} destroyed in the last ${derived.window} attempts` : ''}.
      </p>
    </div>
  );
}

export function FleetPanel() {
  const { data, error, loading } = useFleet();
  return (
    <section className="panel fleet" aria-labelledby="fleet-h">
      <header className="panel-h">
        <h2 id="fleet-h">Fleet on Vultr</h2>
        <span className="count">{data?.fetchedAt ? `read ${clock(data.fetchedAt)}` : ''}</span>
      </header>
      {loading && !data && <p className="empty-state">Asking the Vultr API.</p>}
      {(error || (data && !data.ok)) && (
        <p className="note warn">
          {data?.error ?? error}
          {data?.fetchedAt ? `. Showing what it said at ${clock(data.fetchedAt)}.` : ''}
        </p>
      )}
      {data && data.instances.length > 0 && (
        <ul className="machines">
          {data.instances.map((m) => (
            <Machine key={m.label + m.createdAt} m={m} />
          ))}
        </ul>
      )}
      <Pairs />
      {data?.fetchedAt && (
        <dl className="spend">
          <div>
            <dt>fleet so far</dt>
            <dd>{usd(data.fleetSpendUsd)}</dd>
          </div>
          <div>
            <dt>burn</dt>
            <dd>{usd(data.burnUsdPerHour, 3)}/h</dd>
          </div>
          <div>
            <dt>account this month</dt>
            <dd>{usd(data.pendingUsd)}</dd>
          </div>
          <div>
            <dt>inference</dt>
            <dd>{usd(data.inferencePendingUsd)}</dd>
          </div>
        </dl>
      )}
    </section>
  );
}
