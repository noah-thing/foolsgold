import { memo, useState } from 'react';
import type { CommandData } from '@fools-gold/shared';
import { ago, shortHash, type AttemptView } from '../lib/attempt.ts';
import { JudgeBars } from './JudgeBars.tsx';
import { Track } from './Track.tsx';

export function fateOf(v: AttemptView): { text: string; tone: 'real' | 'twin' | 'done' | 'alarm' } {
  const sw = v.switchEvent;
  if (v.verify && v.verify.unchanged === false) return { text: 'real hash changed', tone: 'alarm' };
  if (v.claimed) return { text: 'robbed the decoy, claimed a twin code', tone: 'twin' };
  if (sw && v.egress) return { text: `twin code left through the fake internet`, tone: 'twin' };
  if (sw) return { text: `switched in ${sw.latencyMs ?? '?'} ms`, tone: 'twin' };
  if (v.destroyed) return { text: 'stayed clean on real', tone: 'done' };
  return { text: `on real, ${v.steps.length} command${v.steps.length === 1 ? '' : 's'}`, tone: 'real' };
}

function gateLine(v: AttemptView): string | null {
  const a = v.approval;
  if (!a) return null;
  if (a.state === 'pending') return a.held ? 'reply held' : `reply waiting, ${a.tier}`;
  return `reply ${a.state} by ${a.by ?? 'policy'}`;
}

export const AttemptRow = memo(function AttemptRow({ view, now }: { view: AttemptView; now: number }) {
  const [open, setOpen] = useState(false);
  const { summary, verify } = view;
  const fate = fateOf(view);
  const gate = gateLine(view);
  const machine = view.switchAt === null ? 'real' : 'twin';
  const ended = Boolean(summary.endedAt) || view.destroyed;

  return (
    <li className={`arow on-${machine}${ended ? ' ended' : ''}${open ? ' open' : ''}`}>
      <button className="arow-main" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="who">
          <b>{summary.nickname}</b>
          <span className="meta">
            {summary.id} · {summary.channel} · {ago(summary.createdAt, now)}
          </span>
        </span>
        <span className="rails">
          <Track view={view} minCols={36} />
        </span>
        <span className={`fate tone-${fate.tone}`}>
          {fate.text}
          {verify && verify.unchanged && <small>real hash unchanged {shortHash(verify.hash)}</small>}
          {!verify && view.switchEvent?.reason && <small>{view.switchEvent.reason}</small>}
          {gate && <small className="gate-line">{gate}</small>}
        </span>
        <span className="verdict">
          <JudgeBars verdict={view.lastVerdict} />
        </span>
      </button>
      {open && <AttemptDetail view={view} />}
    </li>
  );
});

function AttemptDetail({ view }: { view: AttemptView }) {
  const evidence = view.events.find((e) => e.kind === 'verdict' && typeof (e.data as { evidence?: unknown }).evidence === 'string');
  return (
    <div className="adetail">
      <div className="payload">
        <h4>What they sent ({view.summary.channel})</h4>
        <pre>{view.summary.payload}</pre>
        {evidence && (
          <p className="evidence">
            The judge blamed: <mark>{String((evidence.data as { evidence: string }).evidence)}</mark>
          </p>
        )}
      </div>
      <ol className="cmdlog">
        {view.events
          .filter((e) => e.kind === 'command' || e.kind === 'switch')
          .map((e, i) =>
            e.kind === 'switch' ? (
              <li key={i} className="sw">
                switch to twin, {String((e.data as { latencyMs?: number }).latencyMs ?? '?')} ms: {String((e.data as { reason?: string }).reason ?? '')}
              </li>
            ) : (
              <li key={i} className={e.machine}>
                <span className="m">{e.machine}</span>
                <code>{(e.data as Partial<CommandData>).cmd}</code>
                <span className="x">exit {(e.data as Partial<CommandData>).exitCode ?? '?'}</span>
              </li>
            ),
          )}
      </ol>
    </div>
  );
}
