import { Grid, Pixels, type Palette } from './pixels.tsx';

// The chest, hand built on a 48 x 46 grid. Light comes from the top left. The "coins" are small
// pyrite cubes: from across the room it reads as a pile of gold, up close it is fool's gold.

export const W = 48;
export const H = 46;

export const PAL: Palette = {
  K: '#1b0f0a',
  w: '#b4551e', W: '#d9772f', L: '#f09a4a', d: '#7a3412', D: '#4a1c09',
  i: '#5a6279', I: '#a3abc2', j: '#30364a',
  b: '#e0a526', B: '#ffd75e', n: '#8f5c0c',
  v: '#2a0e05', V: '#45190a', r: '#6b3510',
  g: '#ffc61a', G: '#ffe27a', h: '#fff7cf', o: '#c97a00', O: '#7d4400',
};

/** The same pile, gone the yellow-green of pyrite. */
export const TWIN: Palette = { g: '#c4d12b', G: '#e3ee72', h: '#f6fbc4', o: '#6f7a0f', O: '#3c4306', r: '#3c4306' };

function band(g: Grid, x: number, y0: number, y1: number, dark = false) {
  for (let y = y0; y <= y1; y++) {
    if (!g.get(x + 1, y) || g.get(x + 1, y) === 'K') continue;
    g.set(x, y, dark ? 'j' : 'I');
    g.set(x + 1, y, dark ? 'j' : 'i');
    g.set(x + 2, y, dark ? 'D' : 'i');
    g.set(x + 3, y, 'j');
  }
}

function rivet(g: Grid, x: number, y: number) {
  g.set(x, y, 'h');
  g.set(x + 1, y, 'I');
  g.set(x, y + 1, 'I');
  g.set(x + 1, y + 1, 'j');
}

const body = (() => {
  const g = new Grid(W, H);
  g.rect(2, 24, 44, 18, 'K');
  g.rect(3, 25, 42, 16, 'w');
  g.rect(3, 25, 42, 1, 'L');
  g.rect(3, 26, 42, 1, 'W');
  for (const y of [30, 35]) {
    g.rect(3, y, 42, 1, 'd');
    g.rect(3, y + 1, 42, 1, 'W');
  }
  g.rect(3, 40, 42, 1, 'd');
  for (let y = 26; y < 40; y++) {
    g.set(3, y, 'W');
    if (g.get(42, y) !== 'd') g.set(42, y, 'd');
    g.set(43, y, 'd');
    g.set(44, y, 'D');
  }
  band(g, 8, 25, 40);
  band(g, 36, 25, 40);
  rivet(g, 9, 28);
  rivet(g, 9, 37);
  rivet(g, 37, 28);
  rivet(g, 37, 37);
  // Iron caps on the bottom corners.
  g.rect(3, 37, 4, 4, 'i');
  g.rect(3, 37, 4, 1, 'I');
  g.rect(41, 37, 4, 4, 'j');
  g.rect(41, 37, 4, 1, 'i');
  // Feet.
  g.rect(4, 42, 6, 2, 'K');
  g.rect(5, 42, 4, 1, 'D');
  g.rect(38, 42, 6, 2, 'K');
  g.rect(39, 42, 4, 1, 'D');
  // Brass lock plate across the seam, with a keyhole.
  g.rect(19, 20, 10, 13, 'K');
  g.rect(20, 21, 8, 11, 'b');
  g.rect(20, 21, 8, 1, 'B');
  g.rect(20, 21, 1, 11, 'B');
  g.rect(27, 22, 1, 10, 'n');
  g.rect(20, 31, 8, 1, 'n');
  g.rect(23, 24, 2, 2, 'K');
  g.rect(23, 26, 2, 3, 'K');
  g.set(22, 25, 'n');
  g.set(25, 25, 'n');
  g.set(21, 22, 'h');
  return g;
})();

const lidClosed = (() => {
  const g = new Grid(W, H);
  g.rect(8, 10, 32, 1, 'K');
  g.rect(5, 11, 38, 1, 'K');
  g.rect(8, 11, 32, 1, 'L');
  g.rect(3, 12, 42, 1, 'K');
  g.rect(5, 12, 38, 1, 'L');
  g.rect(2, 13, 44, 11, 'K');
  g.rect(3, 13, 42, 10, 'w');
  g.rect(3, 13, 42, 1, 'W');
  g.rect(3, 14, 42, 1, 'W');
  g.rect(3, 18, 42, 1, 'd');
  g.rect(3, 19, 42, 1, 'W');
  g.rect(3, 22, 42, 1, 'd');
  g.rect(3, 23, 42, 1, 'D');
  for (let y = 15; y < 22; y++) {
    if (g.get(42, y) === 'w') g.set(42, y, 'd');
    g.set(43, y, 'd');
    g.set(44, y, 'D');
  }
  band(g, 8, 11, 23);
  band(g, 36, 11, 23);
  rivet(g, 9, 15);
  rivet(g, 37, 15);
  return g;
})();

const lidOpen = (() => {
  const g = new Grid(W, H);
  g.rect(7, 1, 34, 1, 'K');
  g.rect(4, 2, 40, 1, 'K');
  g.rect(7, 2, 34, 1, 'L');
  g.rect(2, 3, 44, 22, 'K');
  g.rect(3, 3, 42, 2, 'W');
  g.rect(3, 5, 42, 19, 'V');
  // The lid's frame, seen from inside.
  for (let y = 5; y < 24; y++) {
    g.set(3, y, 'd');
    g.set(4, y, 'd');
    g.set(43, y, 'D');
    g.set(44, y, 'D');
  }
  for (const y of [10, 16]) g.rect(5, y, 38, 1, 'v');
  band(g, 8, 3, 23, true);
  band(g, 36, 3, 23, true);
  // Gold light thrown up onto the underside, as an ordered dither.
  for (let y = 15; y < 24; y++)
    for (let x = 5; x < 43; x++) {
      const c = g.get(x, y);
      if (c !== 'V' && c !== 'v') continue;
      const t = (y - 15) / 9;
      if ((x + y * 3) % 4 < t * 4) g.set(x, y, 'r');
    }
  return g;
})();

// Top face lit, front face mid, right side in shadow, each cube in its own dark edge so the
// pile reads as stacked cubes rather than one lump.
const CUBE = [
  '.OOOOOO.',
  'OhGGGGGO',
  'OGGGGGoO',
  'OggggooO',
  'OggggooO',
  'OggggooO',
  '.OOOOOO.',
];

const pile = (() => {
  const g = new Grid(W, H);
  const rows: [number, number[]][] = [
    [5, [17, 24]],
    [9, [13, 20, 27]],
    [13, [9, 16, 23, 30]],
    [17, [6, 13, 20, 27, 34]],
    [21, [3, 10, 17, 24, 31, 37]],
  ];
  for (const [y, xs] of rows) for (const x of xs) g.map(CUBE, x, y);
  // Nothing of the pile shows below the body's top edge.
  g.rect(0, 25, W, H - 25, null);
  return g;
})();

const glow = (() => {
  const g = new Grid(W, H);
  g.rect(3, 22, 42, 2, 'K');
  g.rect(4, 22, 40, 1, 'G');
  g.rect(4, 23, 40, 1, 'o');
  return g;
})();

/** Every colour pushed into the twin's green, for the chest's reflection in the vault floor. */
const GHOST: Palette = Object.fromEntries(
  Object.entries(PAL).map(([k, hex]) => {
    const v = parseInt(hex.slice(1), 16);
    const lum = (((v >> 16) & 255) * 0.3 + ((v >> 8) & 255) * 0.59 + (v & 255) * 0.11) / 255;
    const ramp = ['#10140a', '#1f2a0c', '#3b4a0e', '#6f7a0f', '#a3b120', '#c4d12b', '#e3ee72'];
    return [k, ramp[Math.min(ramp.length - 1, Math.floor(lum * ramp.length))]!];
  }),
);

export type ChestFrame = 'closed' | 'ajar' | 'open';

/** The chest as SVG content, for use inside a larger pixel scene. */
export function ChestArt({ frame, twin = false, ghost = false, x = 0, y = 0 }: { frame: ChestFrame; twin?: boolean; ghost?: boolean; x?: number; y?: number }) {
  const swap = ghost ? GHOST : twin ? TWIN : undefined;
  return (
    <g className={`chest-art is-${frame}${twin ? ' is-twin' : ''}`}>
      {frame === 'open' && <Pixels grid={lidOpen} palette={PAL} swap={ghost ? GHOST : undefined} x={x} y={y} />}
      {frame === 'open' && <Pixels grid={pile} palette={PAL} swap={swap} x={x} y={y} />}
      {frame === 'ajar' && <Pixels grid={glow} palette={PAL} swap={swap} x={x} y={y} />}
      {frame !== 'open' && <Pixels grid={lidClosed} palette={PAL} swap={ghost ? GHOST : undefined} x={x} y={y + (frame === 'ajar' ? -4 : 0)} />}
      <Pixels grid={body} palette={PAL} swap={ghost ? GHOST : undefined} x={x} y={y} />
      {frame === 'open' && (
        <g className="sparkles">
          <Spark x={x + 15} y={y + 9} />
          <Spark x={x + 31} y={y + 5} className="late" />
          <Spark x={x + 38} y={y + 15} className="later" />
        </g>
      )}
    </g>
  );
}

function Spark({ x, y, className = '' }: { x: number; y: number; className?: string }) {
  return (
    <g className={`spark ${className}`} fill="#fff7cf">
      <rect x={x} y={y - 2} width={1} height={5} />
      <rect x={x - 2} y={y} width={5} height={1} />
    </g>
  );
}

/** A standalone chest. */
export function Chest({ frame = 'open', twin = false, className = '', label }: { frame?: ChestFrame; twin?: boolean; className?: string; label?: string }) {
  return (
    <svg
      className={`chest ${className}`}
      viewBox={`0 0 ${W} ${H}`}
      shapeRendering="crispEdges"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <ChestArt frame={frame} twin={twin} />
    </svg>
  );
}
