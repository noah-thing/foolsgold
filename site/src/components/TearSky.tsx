import { useEffect, useRef } from 'react';
import sky from '../assets/hero/sky.jpg';
import { useReducedMotion } from '../lib/hooks.ts';
import { coverRect, heatColour } from '../lib/pointillist.ts';

// A photographed sky with a hole torn in it. Inside the hole is the same sky, cloud for cloud,
// redrawn as dots: the twin. It matches because it is sampled from the same photo.

function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

/** A torn outline around an ellipse, in 0..1 units of the frame. */
function tearPath(cx: number, cy: number, rx: number, ry: number, seed = 11): [number, number][] {
  const rand = rng(seed);
  const pts: [number, number][] = [];
  const n = 160;
  let wobble = 0;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    wobble = wobble * 0.72 + (rand() - 0.5) * 0.08;
    const k = 1 + wobble + (rand() - 0.5) * 0.03 + Math.sin(a * 3 + 1) * 0.05;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return pts;
}

export const TEAR = tearPath(0.6, 0.5, 0.13, 0.27);
export const TEAR_CENTRE: [number, number] = [0.6, 0.5];

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function TearSky({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = ref.current!;
    const ctx = el.getContext('2d')!;
    const img = new Image();
    img.src = sky;
    let raf = 0, last = 0, stop = false;
    let cache: { w: number; h: number; cols: number; rows: number; pitch: number; x0: number; y0: number; lum: Float32Array } | null = null;

    const sampleHole = (w: number, h: number) => {
      const pitch = w < 600 ? 3.5 : 4.5;
      const xs = TEAR.map((p) => p[0] * w), ys = TEAR.map((p) => p[1] * h);
      const x0 = Math.min(...xs) - 4, y0 = Math.min(...ys) - 4;
      const cols = Math.ceil((Math.max(...xs) - x0 + 8) / pitch);
      const rows = Math.ceil((Math.max(...ys) - y0 + 8) / pitch);
      const src = coverRect(img, w, h);
      const k = src.w / w;
      const s = document.createElement('canvas');
      s.width = cols;
      s.height = rows;
      const sc = s.getContext('2d', { willReadFrequently: true })!;
      sc.drawImage(img, src.x + x0 * k, src.y + y0 * k, cols * pitch * k, rows * pitch * k, 0, 0, cols, rows);
      const { data } = sc.getImageData(0, 0, cols, rows);
      const lum = new Float32Array(cols * rows);
      for (let i = 0; i < lum.length; i++) lum[i] = (data[i * 4]! * 0.3 + data[i * 4 + 1]! * 0.55 + data[i * 4 + 2]! * 0.15) / 255;
      cache = { w, h, cols, rows, pitch, x0, y0, lum };
    };

    const holePath = (w: number, h: number, grow = 0, seed = 3) => {
      const rand = rng(seed);
      const p = new Path2D();
      const [cx, cy] = [TEAR_CENTRE[0] * w, TEAR_CENTRE[1] * h];
      TEAR.forEach(([x, y], i) => {
        const px = x * w, py = y * h;
        const dx = px - cx, dy = py - cy, d = Math.hypot(dx, dy) || 1;
        const g = grow ? grow * (0.55 + rand() * 0.9) : 0;
        const qx = px + (dx / d) * g, qy = py + (dy / d) * g;
        if (i) p.lineTo(qx, qy);
        else p.moveTo(qx, qy);
      });
      p.closePath();
      return p;
    };

    const draw = (phase: number) => {
      const w = el.clientWidth, h = el.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
        el.width = Math.round(w * dpr);
        el.height = Math.round(h * dpr);
      }
      if (!cache || cache.w !== w || cache.h !== h) sampleHole(w, h);
      const c = cache!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // The real sky, printed: a little matte and a lifted black.
      const src = coverRect(img, w, h);
      ctx.drawImage(img, src.x, src.y, src.w, src.h, 0, 0, w, h);
      ctx.fillStyle = 'rgba(40, 46, 90, 0.08)';
      ctx.fillRect(0, 0, w, h);

      const hole = holePath(w, h);
      const paper = holePath(w, h, 13, 5);

      // The torn layer of paper around the hole, casting a shadow down and to the right.
      ctx.save();
      ctx.shadowColor = 'rgba(8, 12, 40, 0.45)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetX = 5;
      ctx.shadowOffsetY = 7;
      ctx.fillStyle = '#f3f1ea';
      ctx.fill(paper);
      ctx.restore();
      ctx.save();
      ctx.clip(paper);
      const lit = ctx.createLinearGradient(TEAR_CENTRE[0] * w - 200, TEAR_CENTRE[1] * h - 220, TEAR_CENTRE[0] * w + 200, TEAR_CENTRE[1] * h + 220);
      lit.addColorStop(0, '#fbfaf6');
      lit.addColorStop(1, '#d9d6cc');
      ctx.fillStyle = lit;
      ctx.fill(paper);
      ctx.restore();
      // Loose fibres on the torn edge.
      const rand = rng(17);
      ctx.strokeStyle = 'rgba(250, 249, 244, 0.85)';
      ctx.lineWidth = 0.7;
      const [cx, cy] = [TEAR_CENTRE[0] * w, TEAR_CENTRE[1] * h];
      for (const [x, y] of TEAR) {
        for (let k = 0; k < 1; k++) {
          const px = x * w, py = y * h;
          const dx = px - cx, dy = py - cy, d = Math.hypot(dx, dy) || 1;
          const r0 = 9 + rand() * 5, r1 = r0 + 1.5 + rand() * 3.5;
          const j = (rand() - 0.5) * 6;
          ctx.beginPath();
          ctx.moveTo(px + (dx / d) * r0 - (dy / d) * j, py + (dy / d) * r0 + (dx / d) * j);
          ctx.lineTo(px + (dx / d) * r1 - (dy / d) * j * 1.6, py + (dy / d) * r1 + (dx / d) * j * 1.6);
          ctx.stroke();
        }
      }

      // The twin: same sky, sampled through the hole, drawn as dots on ink.
      ctx.save();
      ctx.clip(hole);
      ctx.fillStyle = '#0a0b10';
      ctx.fillRect(c.x0, c.y0, c.cols * c.pitch, c.rows * c.pitch);
      for (let y = 0; y < c.rows; y++) {
        for (let x = 0; x < c.cols; x++) {
          const l = c.lum[y * c.cols + x]!;
          const cloud = smooth(0.42, 0.97, l);
          const seed = ((x * 73856093) ^ (y * 19349663)) % 628 / 100;
          const shimmer = phase ? Math.sin(phase + seed) * 0.05 : 0;
          const px = c.x0 + x * c.pitch + c.pitch / 2, py = c.y0 + y * c.pitch + c.pitch / 2;
          let r: number;
          if (cloud < 0.06) {
            ctx.fillStyle = '#1427dc';
            r = c.pitch * 0.2;
          } else {
            ctx.fillStyle = heatColour(0.42 + cloud * 0.58 + shimmer);
            r = c.pitch * (0.2 + cloud * 0.3);
          }
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // The paper's lifted edge shades the top of the hole.
      ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetX = 6;
      ctx.shadowOffsetY = 8;
      ctx.lineWidth = 10;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.stroke(hole);
      ctx.restore();
    };

    let visible = false, ready = false;
    const loop = (now: number) => {
      raf = 0;
      if (stop || !visible || document.hidden) return;
      if (now - last > 220) {
        last = now;
        draw(now / 1100);
      }
      raf = requestAnimationFrame(loop);
    };
    const kick = () => {
      if (ready && !reduce && !raf && visible && !document.hidden) raf = requestAnimationFrame(loop);
    };
    const start = () => {
      ready = true;
      if (visible) draw(0);
      kick();
    };
    img.decode().then(start).catch(start);
    // Nothing is drawn until the frame scrolls into view, which keeps the first paint light.
    const io = new IntersectionObserver(([e]) => {
      visible = Boolean(e?.isIntersecting);
      if (visible && ready && !last) draw(0);
      kick();
    });
    io.observe(el);
    const ro = new ResizeObserver(() => ready && visible && draw(0));
    ro.observe(el);
    document.addEventListener('visibilitychange', kick);
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', kick);
    };
  }, [reduce]);

  return (
    <canvas
      ref={ref}
      className={className}
      role="img"
      aria-label="A photograph of a blue sky with a hole torn in it. Through the hole the same sky shows again, cloud for cloud, redrawn in glowing dots."
    />
  );
}
