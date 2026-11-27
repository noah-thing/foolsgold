import { useEffect, useRef } from 'react';
import { useReducedMotion } from '../lib/hooks.ts';

// A field of the system's own words. The cells under the mark light up, so two squares, the real
// sandbox and its twin, appear out of DECOY, SWITCH, VERIFY and the rest.
const WORDS = ['DECOY', 'TWIN', 'SWITCH', 'VERIFY', 'HONEY', 'COPY', 'JUDGE', 'REPLAY'];

export function WordField({ className, figure = true, words = WORDS }: { className?: string; figure?: boolean; words?: string[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = ref.current!;
    const ctx = el.getContext('2d')!;
    let mask: number[] = [];
    let cols = 0, rows = 0, cw = 0, ch = 0;
    let raf = 0, stop = false;

    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = el.clientWidth, h = el.clientHeight;
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const size = w < 600 ? 9 : 11;
      ctx.font = `600 ${size}px 'Geist Mono Variable', ui-monospace, monospace`;
      ctx.textBaseline = 'middle';
      cw = Math.ceil(ctx.measureText('SWITCH').width + size * 0.9);
      ch = Math.round(size * 1.75);
      cols = Math.ceil(w / cw);
      rows = Math.ceil(h / ch);
      // Rasterise TWIN at one pixel per cell on the right half, so the copy on the left stays on plain field.
      const sample = document.createElement('canvas');
      sample.width = cols;
      sample.height = rows;
      const sctx = sample.getContext('2d', { willReadFrequently: true })!;
      // The mark, two squares, one behind the other: brighter cells for the front one.
      if (figure) {
        const side = Math.min(rows * 0.56, (cols * 0.5 * cw) / ch) ;
        const sx = (side * ch) / cw;
        const x0 = cols / 2 - sx * 0.62, y0 = rows / 2 - side * 0.62;
        sctx.fillStyle = 'rgba(255,255,255,0.5)';
        sctx.fillRect(x0 + sx * 0.42, y0 + side * 0.42, sx, side);
        sctx.fillStyle = '#fff';
        sctx.fillRect(x0, y0, sx, side);
      }
      const { data } = sctx.getImageData(0, 0, cols, rows);
      mask = Array.from({ length: cols * rows }, (_, i) => data[i * 4 + 3]! / 255);
    };

    const draw = (t: number) => {
      const w = el.clientWidth, h = el.clientHeight;
      ctx.clearRect(0, 0, w, h);
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const i = y * cols + x;
          const lum = mask[i] ?? 0;
          const word = words[(x * 7 + y * 3) % words.length]!;
          const flick = Math.sin(t * 1.3 + x * 0.7 + y * 1.1) > 0.92;
          if (lum > 0.22) {
            ctx.fillStyle = lum > 0.55 ? 'rgba(244, 244, 241, 0.95)' : 'rgba(170, 180, 255, 0.75)';
            ctx.fillRect(x * cw + 1, y * ch + 1, cw - 2, ch - 2);
            ctx.fillStyle = '#0c09cb';
          } else {
            ctx.fillStyle = flick ? 'rgba(244, 244, 241, 0.55)' : 'rgba(150, 165, 255, 0.32)';
          }
          ctx.fillText(word, x * cw + 4, y * ch + ch / 2 + 0.5);
        }
      }
    };

    let last = 0;
    const t0 = performance.now();
    const loop = (now: number) => {
      if (stop) return;
      if (now - last > 160) {
        last = now;
        draw((now - t0) / 1000);
      }
      raf = requestAnimationFrame(loop);
    };
    const start = () => {
      fit();
      draw(0);
      if (!reduce) raf = requestAnimationFrame(loop);
    };
    document.fonts.ready.then(start);
    const ro = new ResizeObserver(() => {
      fit();
      draw(0);
    });
    ro.observe(el);
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [reduce, figure, words]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
