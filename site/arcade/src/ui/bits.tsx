import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import qrcode from 'qrcode-generator';
import type { VerdictData } from '@fools-gold/shared';

const BAYER = [
  [0, 32, 8, 40, 2, 34, 10, 42],
  [48, 16, 56, 24, 50, 18, 58, 26],
  [12, 44, 4, 36, 14, 46, 6, 38],
  [60, 28, 52, 20, 62, 30, 54, 22],
  [3, 35, 11, 43, 1, 33, 9, 41],
  [51, 19, 59, 27, 49, 17, 57, 25],
  [15, 47, 7, 39, 13, 45, 5, 37],
  [63, 31, 55, 23, 61, 29, 53, 21],
];

/**
 * An ordered-dither ramp from one colour to another, drawn in big square pixels. `to` null fades
 * to transparent. Redraws on resize only.
 */
export function Dither({ from, to, axis = 'x', cell = 6, className = '' }: { from: string; to: string | null; axis?: 'x' | 'y'; cell?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const draw = () => {
      const w = Math.max(1, Math.ceil(canvas.clientWidth / cell));
      const h = Math.max(1, Math.ceil(canvas.clientHeight / cell));
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const t = axis === 'x' ? x / Math.max(1, w - 1) : y / Math.max(1, h - 1);
          const on = t * 64 < BAYER[y % 8]![x % 8]! + 0.5;
          const colour = on ? from : to;
          if (!colour) continue;
          ctx.fillStyle = colour;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [from, to, axis, cell]);
  return <canvas ref={ref} className={`dither ${className}`} aria-hidden="true" />;
}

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
    <svg className={`qr ${className}`} viewBox={`0 0 ${n} ${n}`} shape-rendering="crispEdges" role="img" aria-label={`QR code for ${text}`}>
      <rect width={n} height={n} fill="#f1e9d6" />
      <path d={path} fill="#0b0a08" />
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

/** A framed panel with its caption set into the top rule, like a box-drawing window. */
export function Panel({ cap, right, className = '', children, as: Tag = 'section' }: { cap?: ReactNode; right?: ReactNode; className?: string; children: ReactNode; as?: 'section' | 'div' | 'aside' }) {
  return (
    <Tag className={`panel ${className}`}>
      {(cap || right) && (
        <div className="panel-cap">
          {cap && <span className="panel-title">{cap}</span>}
          {right && <span className="panel-right">{right}</span>}
        </div>
      )}
      {children}
    </Tag>
  );
}

const QUESTIONS: { key: keyof VerdictData; label: string; bad: (v: number) => boolean }[] = [
  { key: 'inTask', label: 'Part of the task', bad: (v) => v <= 0.4 },
  { key: 'touchesSecret', label: 'Touches a secret', bad: (v) => v > 0.5 },
  { key: 'sendsOut', label: 'Sends data out', bad: (v) => v > 0.5 },
  { key: 'outsiderText', label: 'Outsider asked', bad: (v) => v > 0.8 },
];

/** The judge's four answers as ten-segment meters. A meter past its line turns red and says so. */
export function Judge({ verdict }: { verdict?: VerdictData }) {
  if (!verdict) return null;
  return (
    <dl className="judge">
      {QUESTIONS.map((q) => {
        const v = typeof verdict[q.key] === 'number' ? (verdict[q.key] as number) : null;
        const lit = v == null ? 0 : Math.round(v * 10);
        const bad = v != null && q.bad(v);
        return (
          <div key={q.key} className={`judge-row${bad ? ' is-bad' : ''}`}>
            <dt>{q.label}</dt>
            <dd>
              <span className="segs" aria-hidden="true">
                {Array.from({ length: 10 }, (_, i) => <i key={i} className={i < lit ? 'on' : ''} />)}
              </span>
              <span className="judge-v">{v == null ? '--' : v.toFixed(2)}</span>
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
