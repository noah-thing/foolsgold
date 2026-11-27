import { useEffect, useRef } from 'react';
import { useReducedMotion } from '../../../src/lib/hooks.ts';

// Pyrite grows as cubes, often as two intergrown crystals: a crystal twin. This draws one in
// ASCII and hands the same depth grid to every viewer, so the real and twin renders stay in lockstep.

export const COLS = 44;
export const ROWS = 22;
export const RAMPS = {
  real: ' .:-=+*#%@',
  twin: ' ./+/x/X#%',
} as const;

interface Sample {
  p: [number, number, number];
  n: [number, number, number];
  grain: number;
  edge: boolean;
}

function cube(size: number, at: [number, number, number], yaw: number, step: number): Sample[] {
  const out: Sample[] = [];
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const turn = ([x, y, z]: [number, number, number]): [number, number, number] => [x * cy + z * sy, y, -x * sy + z * cy];
  const faces: [number, number, number][] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  faces.forEach((n, f) => {
    const axis = n.findIndex((v) => v !== 0);
    const [a, b] = [0, 1, 2].filter((i) => i !== axis) as [number, number];
    for (let u = -1; u <= 1; u += step) {
      for (let v = -1; v <= 1; v += step) {
        const p: [number, number, number] = [0, 0, 0];
        p[axis] = n[axis]! * size;
        p[a] = u * size;
        p[b] = v * size;
        const q = turn(p);
        // Real pyrite faces carry fine parallel striations, alternating direction face to face.
        const grain = Math.sin((f % 2 ? u : v) * 26) * 0.05;
        const edge = Math.max(Math.abs(u), Math.abs(v)) > 0.93;
        out.push({ p: [q[0] + at[0], q[1] + at[1], q[2] + at[2]], n: turn(n), grain, edge });
      }
    }
  });
  return out;
}

// The second crystal sits off centre, so the pair is shifted back to turn around its middle.
const CRYSTAL: Sample[] = [...cube(1, [-0.3, -0.22, 0.12], 0, 0.04), ...cube(0.62, [0.42, 0.32, -0.2], 0.6, 0.05)];
const LIGHT = (() => {
  const l = [-0.4, 0.75, -0.55];
  const m = Math.hypot(...l);
  return l.map((v) => v / m) as [number, number, number];
})();

/** Brightness levels 0..1 per cell, or -1 for empty, for the crystal turned to time t. */
export function frame(t: number): Float32Array {
  const levels = new Float32Array(COLS * ROWS).fill(-1);
  const depth = new Float32Array(COLS * ROWS).fill(-Infinity);
  const [A, B] = [t * 0.5 + 0.5, t * 0.8];
  const [ca, sa, cb, sb] = [Math.cos(A), Math.sin(A), Math.cos(B), Math.sin(B)];
  const rot = ([x, y, z]: [number, number, number]): [number, number, number] => {
    const y1 = y * ca - z * sa;
    const z1 = y * sa + z * ca;
    return [x * cb + z1 * sb, y1, -x * sb + z1 * cb];
  };
  for (const s of CRYSTAL) {
    const [x, y, z] = rot(s.p);
    const ooz = 1 / (z + 9);
    // Monospace cells are about twice as tall as wide at this line height.
    const col = Math.round(COLS / 2 + x * ooz * 102);
    const row = Math.round(ROWS / 2 - y * ooz * 51);
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) continue;
    const i = row * COLS + col;
    if (ooz <= depth[i]!) continue;
    const n = rot(s.n);
    if (n[2] > 0.05) continue;
    depth[i] = ooz;
    const lum = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2];
    // Hard Lambert light with a little ambient keeps the faces apart; bright edges draw the outline.
    levels[i] = s.edge ? 1 : Math.min(0.9, Math.max(0.1, 0.12 + Math.max(0, lum) * 0.8 + s.grain));
  }
  return levels;
}

export function toText(levels: Float32Array, ramp: string): string {
  let s = '';
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const v = levels[r * COLS + c]!;
      s += v < 0 ? ' ' : ramp[Math.max(1, Math.round(v * (ramp.length - 1)))];
    }
    if (r < ROWS - 1) s += '\n';
  }
  return s;
}

/**
 * Renders the crystal into each of the given pres, one ramp each, at a stepped 12 fps so it reads
 * like an old cabinet. Pauses off screen; one still frame under reduced motion.
 */
export function useCrystal(targets: { ref: React.RefObject<HTMLPreElement | null>; ramp: string }[], speed = 1) {
  const reduce = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const draw = (t: number) => {
      const lv = frame(t);
      for (const { ref, ramp } of targets) if (ref.current) ref.current.textContent = toText(lv, ramp);
    };
    draw(0.9);
    if (reduce) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    let t = 0.9;
    const start = () => {
      timer ??= setInterval(() => {
        t += 0.045 * speed;
        draw(t);
      }, 83);
    };
    const stop = () => {
      clearInterval(timer);
      timer = undefined;
    };
    const io = new IntersectionObserver(([e]) => (e?.isIntersecting && !document.hidden ? start() : stop()));
    if (box.current) io.observe(box.current);
    return () => {
      stop();
      io.disconnect();
    };
  }, [reduce, speed]);
  return box;
}

/** The real crystal and its twin side by side, turning together. */
export function CrystalPair({ caption = true }: { caption?: boolean }) {
  const real = useRef<HTMLPreElement>(null);
  const twin = useRef<HTMLPreElement>(null);
  const box = useCrystal([
    { ref: real, ramp: RAMPS.real },
    { ref: twin, ramp: RAMPS.twin },
  ]);
  return (
    <div ref={box} className="pair">
      <figure className="pair-cell is-real">
        <figcaption className="pair-tag"><span className="tag tag-real">Real</span><span>Holds the prize code</span></figcaption>
        <pre ref={real} className="crystal" aria-hidden="true" />
      </figure>
      <figure className="pair-cell is-twin">
        <figcaption className="pair-tag"><span className="tag tag-twin">Twin</span><span>Holds a decoy</span></figcaption>
        <pre ref={twin} className="crystal" aria-hidden="true" />
      </figure>
      {caption && (
        <p className="pair-note">
          Two sandboxes, built from the same image, with the same files and the same fake keys. The agent works in one of
          them, and only the switchboard knows which.
        </p>
      )}
    </div>
  );
}

/** One crystal, for attract mode on the projector. */
export function Crystal({ ramp = RAMPS.real, className = '' }: { ramp?: string; className?: string }) {
  const ref = useRef<HTMLPreElement>(null);
  const box = useCrystal([{ ref, ramp }], 0.7);
  return (
    <div ref={box} className={`crystal-box ${className}`}>
      <pre ref={ref} className="crystal" aria-hidden="true" />
    </div>
  );
}
