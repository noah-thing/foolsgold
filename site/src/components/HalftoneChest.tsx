import { useEffect, useRef } from 'react';

// The chest mark resampled as a halftone: one dot per cell, sized by how bright the pixel is.
export function HalftoneChest({ className, color = '#f4f4f1', cell = 11 }: { className?: string; color?: string; cell?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = ref.current!;
    const img = new Image();
    img.src = '/icon.png';
    let cancelled = false;
    const paint = () => {
      if (cancelled || !img.complete || !img.naturalWidth) return;
      const w = el.clientWidth, h = el.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      const ctx = el.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cols = Math.floor(Math.min(w, h) / cell);
      const sample = document.createElement('canvas');
      sample.width = sample.height = cols;
      const sctx = sample.getContext('2d', { willReadFrequently: true })!;
      sctx.drawImage(img, 0, 0, cols, cols);
      const { data } = sctx.getImageData(0, 0, cols, cols);
      const ox = (w - cols * cell) / 2, oy = (h - cols * cell) / 2;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = color;
      for (let y = 0; y < cols; y++) {
        for (let x = 0; x < cols; x++) {
          const i = (y * cols + x) * 4;
          const lum = (data[i]! * 0.3 + data[i + 1]! * 0.55 + data[i + 2]! * 0.15) / 255;
          const r = Math.min(1, lum * 1.5) * cell * 0.48;
          if (r < 0.7) {
            ctx.globalAlpha = 0.28;
            ctx.fillRect(ox + x * cell + cell / 2 - 0.5, oy + y * cell + cell / 2 - 0.5, 1, 1);
            ctx.globalAlpha = 1;
            continue;
          }
          ctx.beginPath();
          ctx.arc(ox + x * cell + cell / 2, oy + y * cell + cell / 2, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };
    img.onload = paint;
    paint();
    const ro = new ResizeObserver(paint);
    ro.observe(el);
    return () => {
      cancelled = true;
      ro.disconnect();
    };
  }, [color, cell]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
