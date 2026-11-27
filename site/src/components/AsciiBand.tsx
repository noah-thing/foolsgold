import { useEffect, useRef } from 'react';
import { useReducedMotion } from '../lib/hooks.ts';

// Cobalt burning into coral, written in characters, thinning out into the paper below.
const RAMP = ' ..··::;;++oo';
const STOPS: [number, [number, number, number]][] = [
  [0, [20, 39, 220]],
  [0.4, [96, 30, 200]],
  [0.65, [210, 59, 85]],
  [1, [225, 101, 85]],
];

function colourAt(t: number): string {
  for (let i = 1; i < STOPS.length; i++) {
    const [t1, c1] = STOPS[i]!;
    const [t0, c0] = STOPS[i - 1]!;
    if (t <= t1) {
      const k = (t - t0) / (t1 - t0);
      return `rgb(${c0.map((v, j) => Math.round(v + (c1[j]! - v) * k)).join(',')})`;
    }
  }
  return 'rgb(225,101,85)';
}

export function AsciiBand({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = ref.current!;
    const ctx = el.getContext('2d');
    if (!ctx) return;
    let cols = 0, rows = 0, cw = 9, ch = 13, palette: string[] = [];

    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = el.clientWidth, h = el.clientHeight;
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const size = w < 600 ? 10 : 12;
      ctx.font = `500 ${size}px 'Geist Mono Variable', ui-monospace, monospace`;
      ctx.textBaseline = 'top';
      cw = Math.ceil(ctx.measureText('M').width + 1);
      ch = Math.round(size * 1.15);
      cols = Math.ceil(w / cw);
      rows = Math.ceil(h / ch);
      palette = Array.from({ length: 48 }, (_, i) => colourAt(i / 47));
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, el.clientWidth, el.clientHeight);
      for (let y = 0; y < rows; y++) {
        const fade = Math.pow(1 - y / rows, 1.25);
        for (let x = 0; x < cols; x++) {
          const n =
            Math.sin(x * 0.07 + t * 0.6) * 0.5 +
            Math.sin(y * 0.21 - t * 0.45 + x * 0.02) * 0.35 +
            Math.sin((x - y * 2) * 0.045 + t * 0.3) * 0.4;
          const v = fade * (0.72 + n * 0.3);
          if (v < 0.08) continue;
          const glyph = RAMP[Math.min(RAMP.length - 1, Math.floor(v * RAMP.length))]!;
          if (glyph === ' ') continue;
          const k = Math.min(1, Math.max(0, y / rows * 0.85 + (Math.sin(x * 0.03 + t * 0.2) + 1) * 0.12));
          ctx.fillStyle = palette[Math.round(k * 47)]!;
          ctx.globalAlpha = Math.min(1, 0.45 + v * 0.8);
          ctx.fillText(glyph, x * cw, y * ch);
        }
      }
      ctx.globalAlpha = 1;
    };

    let raf = 0, last = 0, visible = false;
    const t0 = performance.now();
    const loop = (now: number) => {
      raf = 0;
      if (!visible || document.hidden) return;
      if (now - last > 110) {
        last = now;
        draw((now - t0) / 1000);
      }
      raf = requestAnimationFrame(loop);
    };
    const kick = () => {
      if (!reduce && !raf && visible && !document.hidden) raf = requestAnimationFrame(loop);
    };

    let ready = false;
    document.fonts.ready.then(() => {
      ready = true;
      fit();
      draw(0);
      kick();
    });
    const ro = new ResizeObserver(() => {
      if (!ready) return;
      fit();
      draw(0);
    });
    ro.observe(el);
    const io = new IntersectionObserver(([e]) => {
      visible = Boolean(e?.isIntersecting);
      kick();
    });
    io.observe(el);
    document.addEventListener('visibilitychange', kick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', kick);
    };
  }, [reduce]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
