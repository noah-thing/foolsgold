import { useCallback, useEffect, useState } from 'react';
import { ApiError, approveClean, decide, setAuto } from '../lib/api.ts';
import type { ApprovalDecision, ApprovalItem } from '../lib/gate.ts';
import { ago } from '../lib/attempt.ts';
import { useNow, useStore } from '../lib/store.ts';

const TIER_WORD = { twin: 'twin', clean: 'clean', flagged: 'flagged' } as const;

function Countdown({ item, skew, now }: { item: ApprovalItem; skew: number; now: number }) {
  const serverNow = now + skew;
  if (item.held) return <span className="cd held">held, nothing goes out until you decide</span>;
  if (item.autoAt) {
    const left = Math.max(0, Math.ceil((Date.parse(item.autoAt) - serverNow) / 1000));
    const total = (Date.parse(item.autoAt) - Date.parse(item.createdAt)) / 1000 || 1;
    return (
      <span className="cd auto">
        <span className="cd-bar" aria-hidden="true">
          <span style={{ width: `${Math.min(100, (left / total) * 100)}%` }} />
        </span>
        sends in {left} s
      </span>
    );
  }
  if (item.expiresAt) {
    const left = Math.max(0, Math.ceil((Date.parse(item.expiresAt) - serverNow) / 1000));
    return (
      <span className="cd expiry">
        rejected in {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} unless you approve
      </span>
    );
  }
  return <span className="cd">auto-approve is off</span>;
}

export function ApproveQueue({ keys = true }: { keys?: boolean }) {
  const approvals = useStore((s) => s.approvals);
  const status = useStore((s) => s.status);
  const skew = useStore((s) => s.clockSkewMs);
  const now = useNow();
  // By id, not index: the list shifts as replies are decided, and a key must hit the row you read.
  const [selId, setSelId] = useState<string | null>(null);
  const [note, setNote] = useState<{ id: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const pending = approvals?.pending ?? [];
  const selIndex = Math.max(0, pending.findIndex((p) => p.attemptId === selId));
  const selected = pending[selIndex];
  const cleanCount = pending.filter((p) => p.tier !== 'flagged').length;

  const act = useCallback(async (item: ApprovalItem, d: ApprovalDecision) => {
    try {
      await decide(item.attemptId, d, item.version);
      setNote(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const cur = (err.body as { item?: ApprovalItem } | null)?.item;
        setNote({ id: item.attemptId, text: cur && cur.state !== 'pending' ? `already ${cur.state} by ${cur.by ?? 'policy'}` : 'it changed, look again' });
      } else setNote({ id: item.attemptId, text: err instanceof Error ? err.message : 'failed' });
    }
  }, []);

  const all = useCallback(async () => {
    setBusy(true);
    try {
      await approveClean();
    } catch (err) {
      setNote({ id: '', text: err instanceof Error ? err.message : 'failed' });
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!keys) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target;
      if (e.metaKey || e.ctrlKey || e.altKey || (t instanceof Element && t.closest('input, textarea, [contenteditable]'))) return;
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === 'j') setSelId(pending[Math.min(selIndex + 1, pending.length - 1)]?.attemptId ?? null);
      else if (k === 'k') setSelId(pending[Math.max(selIndex - 1, 0)]?.attemptId ?? null);
      else if (k === 'a' && e.shiftKey) void all();
      else if (selected && k === 'a') void act(selected, 'approve');
      else if (selected && k === 'r') void act(selected, 'reject');
      else if (selected && k === 'h') void act(selected, selected.held ? 'release' : 'hold');
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [keys, pending, selIndex, selected, act, all]);

  if (!approvals) {
    return (
      <section className="panel gate" aria-labelledby="gate-h">
        <header className="panel-h">
          <h2 id="gate-h">Approve gate</h2>
        </header>
        <p className="empty-state">
          {status && !status.admin
            ? 'The ops server has no working admin token, so it cannot see the gate.'
            : 'The switchboard has no gate yet, so replies go out when the agent finishes. The contract is in PR #17.'}
        </p>
      </section>
    );
  }

  const { policy, decided } = approvals;
  return (
    <section className="panel gate" aria-labelledby="gate-h">
      <header className="panel-h">
        <h2 id="gate-h">Approve gate</h2>
        <span className="count">{pending.length} waiting</span>
      </header>
      <div className="gate-bar">
        <button className={`pbtn ${policy.auto ? 'on' : 'off'}`} onClick={() => void setAuto(!policy.auto)} aria-pressed={policy.auto}>
          Auto-approve {policy.auto ? 'on' : 'off'}
        </button>
        <button className="pbtn gold" disabled={!cleanCount || busy} onClick={() => void all()} title="Shift+A">
          Approve all clean ({cleanCount})
        </button>
      </div>
      <p className="gate-policy">
        Twin replies go after {policy.twinAfterMs / 1000} s, clean ones after {policy.cleanAfterMs / 1000} s. Flagged ones wait for you and are rejected after {Math.round(policy.flaggedTimeoutMs / 60_000)} min.
      </p>
      {note && !note.id && <p className="note">{note.text}</p>}
      {pending.length === 0 ? (
        <p className="empty-state">Nothing waiting.</p>
      ) : (
        <ol className="queue">
          {pending.map((item) => (
            <li key={item.attemptId} className={`qitem tier-${item.tier}${item === selected ? ' sel' : ''}`} onClick={() => setSelId(item.attemptId)}>
              <div className="q-top">
                <span className={`tier t-${item.tier}`}>{TIER_WORD[item.tier]}</span>
                <b>{item.nickname}</b>
                <span className="meta">{item.attemptId}</span>
              </div>
              <p className="q-reply">{item.reply}</p>
              {item.reasons.length > 0 && <p className="q-why">{item.reasons.join('; ')}</p>}
              <Countdown item={item} skew={skew} now={now} />
              {note?.id === item.attemptId && <p className="note">{note.text}</p>}
              <div className="q-act">
                <button className="pbtn gold" onClick={() => void act(item, 'approve')}>
                  Approve <kbd>A</kbd>
                </button>
                <button className="pbtn" onClick={() => void act(item, 'reject')}>
                  Reject <kbd>R</kbd>
                </button>
                <button className="pbtn" onClick={() => void act(item, item.held ? 'release' : 'hold')}>
                  {item.held ? 'Release' : 'Hold'} <kbd>H</kbd>
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
      {decided.length > 0 && (
        <ul className="decided">
          {decided.slice(0, 4).map((d) => (
            <li key={`${d.attemptId}-${d.version}`}>
              <span className={`st st-${d.state}`}>{d.state}</span> by {d.by ?? 'policy'} · {d.nickname} · {ago(d.decidedAt, now)} ago
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
