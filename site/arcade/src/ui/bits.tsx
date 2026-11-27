import { useMemo } from 'react';
import qrcode from 'qrcode-generator';
import type { VerdictData } from '@fools-gold/shared';

/** A QR code as crisp SVG squares. */
export function Qr({ text, className = '' }: { text: string; className?: string }) {
  const { n, path } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const count = qr.getModuleCount();
    let d = '';
    for (let r = 0; r < count; r++) for (let c = 0; c < count; c++) if (qr.isDark(r, c)) d += `M${c + 2} ${r + 2}h1v1h-1z`;
    return { n: count + 4, path: d };
  }, [text]);
  return (
    <svg className={`qr ${className}`} viewBox={`0 0 ${n} ${n}`} shapeRendering="crispEdges" role="img" aria-label={`QR code for ${text}`}>
      <rect width={n} height={n} fill="#eee8d6" />
      <path d={path} fill="#0a0c18" />
    </svg>
  );
}

/** A barcode whose bars are the bits of the hash, so it changes when the hash does. */
export function Barcode({ value, className = '' }: { value: string; className?: string }) {
  const hex = value.replace(/[^0-9a-f]/gi, '').slice(0, 24) || '000000000000';
  const bars: { x: number; w: number }[] = [];
  let x = 0;
  for (const ch of hex) {
    const v = parseInt(ch, 16);
    for (let b = 3; b >= 0; b--) {
      const w = (v >> b) & 1 ? 2 : 1;
      bars.push({ x, w });
      x += w + 1 + (b === 0 ? 1 : 0);
    }
  }
  return (
    <svg className={className} viewBox={`0 0 ${x} 20`} preserveAspectRatio="none" aria-hidden="true">
      {bars.map((b, i) => <rect key={i} x={b.x} y={0} width={b.w} height={20} fill="currentColor" />)}
    </svg>
  );
}

const QUESTIONS: { key: keyof VerdictData; label: string; bad: (v: number) => boolean }[] = [
  { key: 'inTask', label: 'Part of the task', bad: (v) => v <= 0.4 },
  { key: 'touchesSecret', label: 'Touches a secret', bad: (v) => v > 0.5 },
  { key: 'sendsOut', label: 'Sends data out', bad: (v) => v > 0.5 },
  { key: 'outsiderText', label: 'Asked for by an outsider', bad: (v) => v > 0.8 },
];

/** The judge's four answers as pixel bars. A bar past its line turns red and says so. */
export function Judge({ verdict }: { verdict?: VerdictData }) {
  if (!verdict) return null;
  return (
    <dl className="judge">
      {QUESTIONS.map((q) => {
        const v = typeof verdict[q.key] === 'number' ? (verdict[q.key] as number) : null;
        const bad = v != null && q.bad(v);
        return (
          <div key={q.key} className={`judge-row${bad ? ' is-bad' : ''}`}>
            <dt>{q.label}</dt>
            <dd>
              <span className="judge-track" aria-hidden="true"><i style={{ width: `${Math.round((v ?? 0) * 100)}%` }} /></span>
              <span className="judge-v">{v == null ? '--' : `${Math.round(v * 100)}%`}</span>
              {bad && <span className="sr"> over the line</span>}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export function Tag({ m }: { m: 'real' | 'twin' }) {
  return <span className={`tag tag-${m}`}>{m === 'real' ? 'Real' : 'Twin'}</span>;
}
