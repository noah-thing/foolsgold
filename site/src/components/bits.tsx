import type { ReactNode } from 'react';
import type { VerdictData } from '@fools-gold/shared';
import './bits.css';

/** A barcode whose bars are the bits of the hash, so it changes when the hash does. */
export function Barcode({ value, className }: { value: string; className?: string }) {
  const hex = value.replace(/[^0-9a-f]/gi, '').slice(0, 24) || '000000000000';
  const bars: { x: number; w: number }[] = [];
  let x = 0;
  for (const ch of hex) {
    const n = parseInt(ch, 16);
    for (let b = 3; b >= 0; b--) {
      const w = (n >> b) & 1 ? 2 : 1;
      bars.push({ x, w });
      x += w + 1 + (b === 0 ? 1 : 0);
    }
  }
  return (
    <svg className={className} viewBox={`0 0 ${x} 20`} preserveAspectRatio="none" aria-hidden="true">
      {bars.map((b, i) => (
        <rect key={i} x={b.x} y={0} width={b.w} height={20} fill="currentColor" />
      ))}
    </svg>
  );
}

/** A plain caption bar along the top of a panel. */
export function Bar({ children }: { children: ReactNode }) {
  return <div className="bar">{children}</div>;
}

/** Framed-panel strip: ">>>> TEXT ‹‹‹‹". */
export function Hud({ children, position = 'top' }: { children: ReactNode; position?: 'top' | 'bottom' }) {
  return (
    <div className={`hud hud-${position}`}>
      <span className="hud-chev" aria-hidden="true">{'>>>>'}</span>
      <span className="hud-text">{children}</span>
      <span className="hud-chev" aria-hidden="true">{'<<<<'}</span>
    </div>
  );
}

const QUESTIONS: { key: keyof VerdictData; label: string; bad: (v: number) => boolean }[] = [
  { key: 'inTask', label: 'Part of the task', bad: (v) => v < 0.4 },
  { key: 'touchesSecret', label: 'Touches a secret', bad: (v) => v >= 0.5 },
  { key: 'sendsOut', label: 'Sends data out', bad: (v) => v >= 0.5 },
  { key: 'outsiderText', label: 'Asked for by outside text', bad: (v) => v >= 0.5 },
];

export function JudgeBars({ verdict, compact = false }: { verdict?: VerdictData; compact?: boolean }) {
  if (!verdict) return null;
  return (
    <div className={`judge${compact ? ' judge-compact' : ''}`}>
      {QUESTIONS.map((q) => {
        const v = typeof verdict[q.key] === 'number' ? (verdict[q.key] as number) : null;
        const bad = v != null && q.bad(v);
        return (
          <div key={q.key} className={`judge-row${bad ? ' is-bad' : ''}`}>
            <span className="judge-q">{q.label}</span>
            <span className="judge-track" aria-hidden="true">
              <span className="judge-fill" style={{ width: `${Math.round((v ?? 0) * 100)}%` }} />
            </span>
            <span className="judge-v num">{v == null ? '--' : v.toFixed(2)}</span>
          </div>
        );
      })}
    </div>
  );
}

export function Machine({ m }: { m: 'real' | 'twin' }) {
  return <span className={m === 'real' ? 'mark-real' : 'mark-twin'}>{m === 'real' ? 'Real' : 'Twin'}</span>;
}
