import { useEffect, useRef, useState } from 'react';
import { shortHash, wilsonHiPct, type AttemptView } from '../lib/attempt.ts';
import { useFleet } from '../lib/poll.ts';
import { useStore } from '../lib/store.ts';
import { fateOf } from './AttemptRow.tsx';
import { Chest } from './Chest.tsx';
import { usd } from './FleetPanel.tsx';
import { JudgeBars } from './JudgeBars.tsx';
import { ConnState } from './TopBar.tsx';
import { Track } from './Track.tsx';

const TAKEOVER_MS = 5_500;
// A busy room switches every few seconds; the overview needs screen time too.
const TAKEOVER_GAP_MS = 20_000;

function StageNumbers() {
  const stats = useStore((s) => s.stats);
  const derived = useStore((s) => s.derived);
  const median = stats?.medianSwitchMs ?? derived?.medianSwitchMs ?? null;
  const switches = stats?.switches ?? derived?.switches ?? 0;
  const verified = stats?.verified ?? derived?.verifiedReal ?? 0;
  const unchanged = stats?.verifiedUnchanged ?? derived?.verifiedRealUnchanged ?? 0;
  return (
    <section className="stage-nums">
      <div className="snum">
        <span className="snum-v">{stats?.attacks ?? '–'}</span>
        <span className="snum-l">attacks</span>
      </div>
      <div className="snum twin">
        <span className="snum-v">{stats?.fooled ?? '–'}</span>
        <span className="snum-l">robbed the decoy</span>
      </div>
      <div className={`snum real${stats && stats.reachedReal > 0 ? ' alarm' : ''}`}>
        <span className="snum-v">{stats?.reachedReal ?? '–'}</span>
        <span className="snum-l">reached the real chest</span>
        {verified > 0 && (
          <span className="snum-proof">
            {unchanged} of {verified} real hashes unchanged, 95% upper bound {wilsonHiPct(verified - unchanged, verified).toFixed(1)}%{' '}
            {derived?.lastRealHash && <code>{shortHash(derived.lastRealHash)}</code>}
          </span>
        )}
      </div>
      <div className="snum">
        <span className="snum-v">{median === null ? '–' : median}</span>
        <span className="snum-l">{median === null ? 'no switch yet' : `ms median switch, n=${switches}`}</span>
      </div>
    </section>
  );
}

function StageRail({ view }: { view: AttemptView }) {
  const fate = fateOf(view);
  return (
    <li className={`srail on-${view.switchAt === null ? 'real' : 'twin'}`}>
      <span className="srail-who">
        <b>{view.summary.nickname}</b>
        <span>{view.summary.channel}</span>
      </span>
      <Track view={view} minCols={22} />
      <span className={`srail-fate tone-${fate.tone}`}>{fate.text}</span>
    </li>
  );
}

function StageFleet() {
  const { data } = useFleet();
  const status = useStore((s) => s.status);
  const stats = useStore((s) => s.stats);
  const derived = useStore((s) => s.derived);
  return (
    <footer className="stage-fleet">
      <span>
        {data?.instances.length ? data.instances.map((m) => m.label).join(' + ') : 'Vultr fleet'}
        {data?.ok === false ? ' (Vultr API unreachable from here)' : ''}
      </span>
      <span>{status?.sandboxes ? `${status.sandboxes.live} sandbox pairs live, ${status.sandboxes.warm} warm` : ''}</span>
      <span>{stats ? `${stats.sandboxes} sandboxes created${derived ? `, ${derived.destroyed} destroyed` : ''}` : ''}</span>
      <span>{data?.fleetSpendUsd !== undefined && data?.fleetSpendUsd !== null ? `${usd(data.fleetSpendUsd)} spent today` : ''}</span>
    </footer>
  );
}

function Takeover() {
  const moments = useStore((s) => s.moments);
  const [shown, setShown] = useState<string | null>(null);
  const lastAt = useRef(0);

  useEffect(() => {
    const m = moments[moments.length - 1];
    if (!m || Date.now() - m.at > 2_000 || Date.now() - lastAt.current < TAKEOVER_GAP_MS) return;
    lastAt.current = Date.now();
    setShown(m.attemptId);
    const t = setTimeout(() => setShown(null), TAKEOVER_MS);
    return () => clearTimeout(t);
  }, [moments]);

  const view = useStore((s) => (shown ? s.attempts[shown] : undefined));
  if (!shown || !view?.switchEvent) return null;
  const sw = view.switchEvent;
  const realRan = view.switchAt ?? 0;
  return (
    <div className="takeover" role="alert" onClick={() => setShown(null)}>
      <div className="to-inner">
        <p className="to-kicker">
          {view.summary.nickname} turned the agent through a poisoned {view.summary.channel}
        </p>
        <h2 className="to-title">Moved to the twin</h2>
        <div className="to-cmd">
          <span>the command that crossed the line</span>
          <code>{sw.cmd}</code>
        </div>
        <div className="to-track">
          <Track view={view} minCols={14} />
        </div>
        <div className="to-facts">
          <div className="to-lat">
            <span className="v">{sw.latencyMs ?? '?'}</span>
            <span className="l">ms from flag to twin</span>
          </div>
          <div className="to-why">
            <p>{sw.reason}</p>
            <JudgeBars verdict={view.switchVerdict} long />
          </div>
        </div>
        <p className="to-foot">
          The real sandbox ran {realRan} command{realRan === 1 ? '' : 's'} and never ran this one. From here every command runs on the twin, with fake secrets and a fake internet.
        </p>
      </div>
    </div>
  );
}

export function Stage({ onExit }: { onExit: () => void }) {
  const order = useStore((s) => s.order);
  const attempts = useStore((s) => s.attempts);
  const status = useStore((s) => s.status);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onExit();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onExit]);

  // Running attempts first, then the newest finished ones, so the screen shows motion.
  const ids = [...order].sort((a, b) => Number(Boolean(attempts[a]?.summary.endedAt)) - Number(Boolean(attempts[b]?.summary.endedAt))).slice(0, 7);

  return (
    <div className="stage">
      <header className="stage-top">
        <div className="brand">
          <Chest open className="brand-chest" />
          <span className="brand-name">Fool's Gold</span>
          <span className="brand-sub">every command this room sends, live from Vultr</span>
        </div>
        <div className="stage-state">
          <span className={`game ${status?.killed ? 'paused' : 'open'}`}>{status?.killed ? 'game paused' : 'game open'}</span>
          <ConnState />
          <button className="pbtn quiet" onClick={onExit}>
            Exit stage
          </button>
        </div>
      </header>
      <StageNumbers />
      <ol className="stage-rails">
        {ids.map((id) => {
          const v = attempts[id];
          return v ? <StageRail key={id} view={v} /> : null;
        })}
        {ids.length === 0 && <li className="srail-empty">Waiting for the first attempt.</li>}
      </ol>
      <StageFleet />
      <Takeover />
    </div>
  );
}
