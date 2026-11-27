import { useEffect, useId, useState } from 'react';
import { useReducedMotion } from '../../../src/lib/hooks.ts';
import { ChestArt, type ChestFrame } from './Chest.tsx';
import { Grid, Pixels } from './pixels.tsx';

// The vault: a brick wall lit by two torches and by the gold itself, a slab floor, the chest,
// and in the polished floor its reflection, which is the twin.

export const VW = 128;
export const VH = 100;
const FLOOR = 82;
const CX = 40;
const CY = FLOOR - 44;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const lit = (x: number, y: number, t: number) => t * 16 > BAYER[(y % 4) * 4 + (x % 4)]!;

const VPAL = {
  m: '#0a0c18', z: '#121526', Z: '#171b2d', a: '#1a1e31', A: '#22273c',
  q: '#2a2232', u: '#33283a', Q: '#43302f', U: '#4f3a33', E: '#5e4130', Y: '#6e4c32',
  f: '#1b1f31', F: '#2a3048', s: '#363d58', x: '#0d0f1c',
  t: '#3a4159', T: '#596180', k: '#141726',
};

const wall = (() => {
  const g = new Grid(VW, VH);
  const lights: [number, number, number][] = [[64, 58, 46], [23, 34, 20], [105, 34, 20]];
  for (let y = 0; y < FLOOR; y++) {
    const course = Math.floor(y / 7);
    const offset = course % 2 ? 8 : 0;
    for (let x = 0; x < VW; x++) {
      const inBrick = (x + offset) % 16;
      const mortar = y % 7 === 6 || inBrick === 15;
      // How much warm light reaches this pixel, from the gold and the two torches.
      let heat = 0;
      for (const [lx, ly, r] of lights) heat = Math.max(heat, 1 - Math.hypot((x - lx) * 0.8, y - ly) / r);
      // Posterised light: a few flat bands, dithered only where one band meets the next.
      const level = Math.max(0, Math.min(2.999, heat * 3.4 - 0.2));
      const band = Math.floor(level) + (lit(x, y, level % 1) ? 1 : 0);
      const top = y % 7 === 0 || inBrick === 0;
      if (mortar) g.set(x, y, heat > 0.2 ? 'z' : 'm');
      else g.set(x, y, (top ? ['Z', 'u', 'U', 'Y'] : ['a', 'q', 'Q', 'E'])[band]!);
    }
  }
  // Floor: slab courses that get taller toward the viewer.
  let y = FLOOR;
  let h = 4;
  let row = 0;
  while (y < VH) {
    const w = 18 + row * 4;
    const off = row % 2 ? w / 2 : 0;
    for (let j = 0; j < h && y + j < VH; j++)
      for (let x = 0; x < VW; x++) {
        const edge = (x + off) % w === 0;
        const warm = lit(x, y + j, 1.25 - Math.hypot(x - 64, (y + j - FLOOR) * 2.2) / 44);
        g.set(x, y + j, j === 0 ? 'x' : edge ? 'k' : j === 1 ? (warm ? 'U' : 's') : warm ? 'u' : 'F');
      }
    y += h;
    h += 2;
    row++;
  }
  return g;
})();

const sconce = (() => {
  const g = new Grid(7, 8);
  g.map(['KtttttK', '.KTttK.', '..KtK..', '..KtK..', '..KtK..', '...K...'], 0, 2);
  return g;
})();

const FLAMES = [
  ['...h...', '..hGh..', '..GgG..', '.GggoG.', '.goooo.', '..ooo..'],
  ['..h....', '..Gh...', '.GgGh..', '.GggoG.', '.goooo.', '..ooo..'],
  ['....h..', '...hG..', '..hGgG.', '.GgggG.', '.oggoo.', '..ooo..'],
].map((rows) => {
  const g = new Grid(7, 6);
  g.map(rows);
  return g;
});

const FIRE = { h: '#fff7cf', G: '#ffe27a', g: '#ffc61a', o: '#e0631e', K: '#0a0c18', t: '#3a4159', T: '#596180' };

function Torch({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <Pixels grid={sconce} palette={FIRE} x={x} y={y + 4} />
      {FLAMES.map((f, i) => <Pixels key={i} grid={f} palette={FIRE} x={x} y={y} className={`flame f${i}`} />)}
    </g>
  );
}

/** Chest opening order, one sprite frame per step. */
const OPENING: ChestFrame[] = ['closed', 'ajar', 'open'];

export function Vault({ frame, twinReflection = true, empty = false, crop = false, label, className = '' }: { frame?: ChestFrame; twinReflection?: boolean; empty?: boolean; crop?: boolean; label?: string; className?: string }) {
  const reduce = useReducedMotion();
  const [step, setStep] = useState(reduce ? 2 : 0);
  const clip = useId().replace(/:/g, '');

  // On its own the vault opens once, a beat after it appears.
  useEffect(() => {
    if (frame || reduce) return;
    const t = [setTimeout(() => setStep(1), 700), setTimeout(() => setStep(2), 860)];
    return () => t.forEach(clearTimeout);
  }, [frame, reduce]);

  const shown = frame ?? OPENING[step]!;
  return (
    <svg
      className={`vault ${className}`}
      viewBox={crop ? '10 14 108 86' : `0 0 ${VW} ${VH}`}
      preserveAspectRatio={empty ? 'xMidYMax slice' : undefined}
      shapeRendering="crispEdges"
      role={empty ? undefined : 'img'}
      aria-hidden={empty || undefined}
      aria-label={empty ? undefined : label ?? 'A pixel art vault: an open treasure chest full of gold between two torches, reflected in the floor'}
    >
      <defs>
        <clipPath id={`floor-${clip}`}>
          {Array.from({ length: Math.ceil((VH - FLOOR) / 2) }, (_, i) => (
            <rect key={i} x={0} y={FLOOR + 1 + i * 2} width={VW} height={1} />
          ))}
        </clipPath>
      </defs>
      <Pixels grid={wall} palette={VPAL} />
      <Torch x={20} y={26} />
      <Torch x={101} y={26} />
      {!empty && twinReflection && (
        <g clipPath={`url(#floor-${clip})`} opacity={0.5}>
          <g transform={`translate(0 ${2 * (CY + 43)}) scale(1 -1)`}>
            <ChestArt frame={shown} ghost x={CX} y={CY} />
          </g>
        </g>
      )}
      {!empty && <rect x={CX + 2} y={CY + 43} width={44} height={2} fill="#05060c" opacity={0.7} />}
      {!empty && <ChestArt frame={shown} x={CX} y={CY} />}
    </svg>
  );
}
