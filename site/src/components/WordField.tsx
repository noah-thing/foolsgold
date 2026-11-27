import { useEffect, useRef } from 'react';
import { useReducedMotion } from '../lib/hooks.ts';

// A field of the system's own words. The cells under the chest mark light up, so the chest
// appears out of DECOY, TWIN, SWITCH and VERIFY.
const WORDS = ['DECOY', 'TWIN', 'SWITCH', 'VERIFY', 'HONEY', 'COPY', 'FAKE', 'REPLAY'];

export function WordField({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = ref.current!;
    const ctx = el.getContext('2d')!;
    const img = new Image();
    img.src = '/icon.png';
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
      if (!img.complete || !img.naturalWidth) return;
      // The chest sits in a square on the right half, so the copy on the left stays on plain field.
      const side = Math.min(rows, Math.round((cols * cw * 0.5) / ch));
      const ox = Math.max(0, cols - Math.round((side * ch) / cw) - 1);
      const oy = Math.max(0, Math.round((rows - side) / 2));
      const sw = Math.round((side * ch) / cw);
      const sample = document.createElement('canvas');
      sample.width = sw;
      sample.height = side;
      const sctx = sample.getContext('2d', { willReadFrequently: true })!;
      sctx.drawImage(img, 0, 0, sw, side);
      const { data } = sctx.getImageData(0, 0, sw, side);
      mask = Array.from({ length: cols * rows }, (_, i) => {
        const x = (i % cols) - ox, y = Math.floor(i / cols) - oy;
        if (x < 0 || y < 0 || x >= sw || y >= side) return 0;
        const j = (y * sw + x) * 4;
        return (data[j]! * 0.3 + data[j + 1]! * 0.55 + data[j + 2]! * 0.15) / 255;
      });
    };

    const draw = (t: number) => {
      const w = el.clientWidth, h = el.clientHeight;
      ctx.clearRect(0, 0, w, h);
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const i = y * cols + x;
          const lum = mask[i] ?? 0;
          const word = WORDS[(x * 7 + y * 3) % WORDS.length]!;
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
    Promise.all([document.fonts.ready, img.decode().catch(() => undefined)]).then(start);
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
  }, [reduce]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
