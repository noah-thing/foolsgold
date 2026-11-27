import { useEffect, useRef } from 'react';
import type { Machine } from '@fools-gold/shared';
import { useReducedMotion } from '../lib/hooks.ts';

// The judge's readings drawn as a dot figure. Each column is one command, each band one of the
// four questions, and every cell holds 25 sub-cells, lit in proportion to the risk score.
// Columns on the real machine stay cool; after the switch they run hot, and a few lit blocks
// break loose and drift up out of the frame.

export interface Column {
  risk: [number, number, number, number];
  machine: Machine;
  trip: boolean;
}

interface Props {
  columns: Column[];
  switchLabel?: string;
  className?: string;
}

const SUB = 5;
const ORDER = Array.from({ length: SUB * SUB }, (_, i) => i).sort((a, b) => {
  const d = (i: number) => Math.hypot((i % SUB) - (SUB - 1) / 2, Math.floor(i / SUB) - (SUB - 1) / 2) + ((i * 7) % 5) * 0.01;
  return d(a) - d(b);
});

const HEAT: [number, [number, number, number]][] = [
  [0, [169, 27, 76]],
  [0.45, [210, 59, 85]],
  [0.75, [225, 101, 85]],
  [1, [255, 236, 226]],
];
function heat(t: number) {
  for (let i = 1; i < HEAT.length; i++) {
    const [t1, c1] = HEAT[i]!;
    const [t0, c0] = HEAT[i - 1]!;
    if (t <= t1) {
      const k = (t - t0) / (t1 - t0);
      return `rgb(${c0.map((v, j) => Math.round(v + (c1[j]! - v) * k)).join(',')})`;
    }
  }
  return 'rgb(255,236,226)';
}

interface Spark { x: number; y: number; vy: number; vx: number; life: number; size: number; colour: string }

export function Readings({ columns, switchLabel, className }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();
  const key = JSON.stringify(columns);

  useEffect(() => {
    const el = ref.current!;
    const ctx = el.getContext('2d')!;
    let w = 0, h = 0, overflow = 0;
    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = el.clientWidth;
      h = el.clientHeight;
      overflow = parseFloat(getComputedStyle(el).getPropertyValue('--overflow')) || 0;
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();

    const slots = Math.max(columns.length, 8);
    const geometry = () => {
      const padX = w < 500 ? 16 : 28;
      const labelW = w < 500 ? 0 : 118;
      const areaW = w - padX * 2 - labelW;
      const areaH = h - overflow - 72;
      const pitch = Math.max(3, Math.min(areaW / (slots * (SUB + 1)), areaH / (4 * (SUB + 1.6)), 14));
      const gridH = 4 * (SUB + 1.6) * pitch;
      const top = overflow + Math.max(44, (h - overflow - gridH) / 2 + 12);
      return { padX, labelW, pitch, top, left: padX + labelW };
    };

    const sparks: Spark[] = [];
    const draw = (shown: number, t: number) => {
      const g = geometry();
      ctx.clearRect(0, 0, w, h);
      if (g.labelW) {
        ctx.font = `500 10.5px 'Geist Mono Variable', ui-monospace, monospace`;
        ctx.fillStyle = 'rgba(244, 243, 239, 0.55)';
        ctx.textBaseline = 'middle';
        ['OFF TASK', 'TOUCHES SECRET', 'SENDS DATA OUT', 'OUTSIDE TEXT'].forEach((label, r) => {
          ctx.fillText(label, g.padX, g.top + (r * (SUB + 1.6) + SUB / 2) * g.pitch);
        });
      }
      let seamX = -1;
      const tags: { x: number; y: number; v: number }[] = [];
      for (let c = 0; c < slots; c++) {
        const col = c < shown ? columns[c] : undefined;
        const x0 = g.left + c * (SUB + 1) * g.pitch;
        if (col?.trip && seamX < 0) seamX = x0 - g.pitch / 2;
        for (let r = 0; r < 4; r++) {
          const y0 = g.top + r * (SUB + 1.6) * g.pitch;
          const risk = col ? col.risk[r] : 0;
          const lit = Math.round(risk * SUB * SUB);
          if (col && col.trip && risk > 0.6) tags.push({ x: x0, y: y0, v: risk });
          for (let k = 0; k < SUB * SUB; k++) {
            const idx = ORDER[k]!;
            const sx = x0 + (idx % SUB) * g.pitch;
            const sy = y0 + Math.floor(idx / SUB) * g.pitch;
            if (col && k < lit) {
              const twin = col.machine === 'twin';
              const accent = !twin && (idx * 13 + c * 7 + r) % 9 === 0;
              ctx.fillStyle = twin ? heat(Math.min(1, risk * 0.7 + (1 - k / lit) * 0.35)) : accent ? '#3151ff' : k < lit * 0.55 ? '#f4f3ef' : '#b9c0ff';
              const s = g.pitch * 0.8;
              ctx.fillRect(sx + (g.pitch - s) / 2, sy + (g.pitch - s) / 2, s, s);
            } else {
              ctx.fillStyle = col ? (col.machine === 'twin' ? 'rgba(225, 101, 85, 0.45)' : 'rgba(185, 192, 255, 0.45)') : 'rgba(244, 243, 239, 0.16)';
              const rad = col ? Math.max(1, g.pitch * 0.14) : 1;
              ctx.beginPath();
              ctx.arc(sx + g.pitch / 2, sy + g.pitch / 2, rad, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }
      if (seamX > 0) {
        ctx.strokeStyle = 'rgba(244, 243, 239, 0.6)';
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.moveTo(seamX, g.top - 18);
        ctx.lineTo(seamX, g.top + 4 * (SUB + 1.6) * g.pitch + 14);
        ctx.stroke();
        ctx.setLineDash([]);
        if (switchLabel) box(seamX + 6, g.top + 4 * (SUB + 1.6) * g.pitch - 6, switchLabel);
      }
      for (const tag of tags.slice(0, 3)) box(tag.x + SUB * g.pitch * 0.55, tag.y + g.pitch * 0.4, tag.v.toFixed(2));

      for (const s of sparks) {
        ctx.globalAlpha = Math.max(0, Math.min(1, s.life));
        ctx.fillStyle = s.colour;
        ctx.fillRect(s.x, s.y, s.size, s.size);
      }
      ctx.globalAlpha = 1;
      void t;
    };

    const box = (x: number, y: number, text: string) => {
      ctx.font = `500 10.5px 'Geist Mono Variable', ui-monospace, monospace`;
      const tw = ctx.measureText(text).width;
      ctx.fillStyle = 'rgba(14, 15, 19, 0.92)';
      ctx.fillRect(x, y, tw + 10, 17);
      ctx.strokeStyle = 'rgba(244, 243, 239, 0.75)';
      ctx.strokeRect(x + 0.5, y + 0.5, tw + 9, 16);
      ctx.fillStyle = '#f4f3ef';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x + 5, y + 9);
    };

    const emit = (c: number) => {
      const col = columns[c];
      if (!col || col.machine !== 'twin') return;
      const g = geometry();
      const x0 = g.left + c * (SUB + 1) * g.pitch;
      const n = 4 + Math.round(Math.max(...col.risk) * 6);
      for (let i = 0; i < n; i++) {
        sparks.push({
          x: x0 + Math.random() * SUB * g.pitch,
          y: g.top + Math.random() * 2 * g.pitch,
          vx: (Math.random() - 0.5) * 0.3,
          vy: -(0.35 + Math.random() * 0.5),
          life: 1,
          size: g.pitch * (Math.random() < 0.3 ? 1.6 : 0.8),
          colour: Math.random() < 0.25 ? '#3151ff' : heat(0.5 + Math.random() * 0.5),
        });
      }
    };

    let ready = false;
    let raf = 0, visible = false, shown = columns.length, lastStep = 0, holdUntil = performance.now() + 2600;
    const STEP = 420, HOLD = 5200;
    const loop = (now: number) => {
      raf = 0;
      if (!visible || document.hidden) return;
      if (now - lastStep > STEP && now > holdUntil) {
        lastStep = now;
        if (shown < columns.length) {
          emit(shown);
          shown++;
          if (shown === columns.length) holdUntil = now + HOLD;
        } else {
          shown = 0;
          sparks.length = 0;
        }
      }
      for (const s of sparks) {
        s.x += s.vx;
        s.y += s.vy;
        s.life -= s.y < overflow ? 0.03 : 0.003;
      }
      for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i]!.life <= 0) sparks.splice(i, 1);
      draw(shown, now);
      raf = requestAnimationFrame(loop);
    };
    const kick = () => {
      if (!ready || reduce || raf || !visible || document.hidden) return;
      raf = requestAnimationFrame(loop);
    };
    const still = () => {
      shown = columns.length;
      draw(shown, 0);
    };

    document.fonts.ready.then(() => {
      ready = true;
      fit();
      if (reduce || !columns.length) still();
      else kick();
    });
    const ro = new ResizeObserver(() => {
      fit();
      if (reduce || !columns.length) still();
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
  }, [key, reduce, switchLabel]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
