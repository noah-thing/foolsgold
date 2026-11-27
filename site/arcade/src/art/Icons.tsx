import { Grid, Pixels } from './pixels.tsx';

// 16 x 16 icons in the chest's palette, one per step of a round.

const PAL = {
  K: '#0a0c18', p: '#eee8d6', P: '#bdb39a', s: '#8b8a99', r: '#ff5d4d', R: '#a8281e',
  g: '#ffc61a', G: '#ffe27a', o: '#c97a00', i: '#5a6279', I: '#a3abc2', j: '#30364a',
  t: '#c4d12b', T: '#6f7a0f', h: '#fff7cf', b: '#121627',
};

const MAPS: Record<string, string[]> = {
  message: [
    '................',
    '..KKKKKKKKKK....',
    '..KppppppppKK...',
    '..KpssssspPpKK..',
    '..KppppppPPPPK..',
    '..KpssssssssPK..',
    '..KppppppppppK..',
    '..KpsssssspppK..',
    '..KppppppppppK..',
    '..KprrrrrrrrpK..',
    '..KpRRRRRRRRpK..',
    '..KppppppppppK..',
    '..KpsssssppppK..',
    '..KPPPPPPPPPPK..',
    '..KKKKKKKKKKKK..',
    '................',
  ],
  agent: [
    '................',
    '.KKKKKKKKKKKKKK.',
    '.KIIIIIIIIIIIiK.',
    '.KIbbbbbbbbbbiK.',
    '.KIbgbbbbbbbbiK.',
    '.KIbbgbbbbbbbiK.',
    '.KIbgbbbbbbbbiK.',
    '.KIbbbbggggbbiK.',
    '.KIbbbbbbbbbbiK.',
    '.KIiiiiiiiiiijK.',
    '.KKKKKKKKKKKKKK.',
    '......KiiK......',
    '....KKKiiKKK....',
    '....KIIIIiiK....',
    '....KKKKKKKK....',
    '................',
  ],
  alarm: [
    '.......K........',
    '..K....r....K...',
    '...r...r...r....',
    '................',
    '.r...KKKKKK...r.',
    '....KrrrrrRK....',
    '...KrhhrrrrRK...',
    '...KrhrrrrrRK...',
    '...KrrrrrrrRK...',
    '...KrrrrrrrRK...',
    '...KrrrrrrrRK...',
    '..KKKKKKKKKKKK..',
    '..KIIIIIIIIiiK..',
    '..KiiiiiiiijjK..',
    '..KKKKKKKKKKKK..',
    '................',
  ],
  loupe: [
    '................',
    '....KKKKKK......',
    '...KIIIIIiK.....',
    '..KIbbbbbbiK....',
    '..KIbbTTbbiK....',
    '..KIbtttTbiK....',
    '..KIbtttTbiK....',
    '..KIbtttTbiK....',
    '..KIbbbbbbiK....',
    '...KiiiiijK.....',
    '....KKKKKKoK....',
    '..........KoK...',
    '...........KoK..',
    '............KoK.',
    '.............KK.',
    '................',
  ],
};

const GRIDS = Object.fromEntries(
  Object.entries(MAPS).map(([k, rows]) => {
    const g = new Grid(16, 16);
    g.map(rows);
    return [k, g];
  }),
) as Record<keyof typeof MAPS, Grid>;

export type IconName = 'message' | 'agent' | 'alarm' | 'loupe';

export function Icon({ name, className = '' }: { name: IconName; className?: string }) {
  return (
    <svg className={`icon ${className}`} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      <Pixels grid={GRIDS[name]} palette={PAL} />
    </svg>
  );
}

const MARK = [
  '................',
  '...KKKKKKKKKK...',
  '..KLLLLLLLLLLK..',
  '.KWwwiwwwwiwwdK.',
  '.KwwwiwwwwiwwdK.',
  '.KdddiddddidddK.',
  '.KKKKKKbbKKKKKK.',
  '.KwwwiwbKwiwwdK.',
  '.KWwwiwbbwiwwdK.',
  '.KwwwiwwwwiwwdK.',
  '.KdddidddddiddK.',
  '.KwwwiwwwwiwwdK.',
  '.KWwwiwwwwiwwdK.',
  '.KKKKKKKKKKKKKK.',
  '..KK........KK..',
  '................',
];
const MARK_PAL = { K: '#1b0f0a', L: '#f09a4a', W: '#d9772f', w: '#b4551e', d: '#7a3412', i: '#8a92aa', b: '#ffc61a' };
const markGrid = (() => {
  const g = new Grid(16, 16);
  g.map(MARK);
  return g;
})();

/** The brand mark: the chest, closed, at 16 px. */
export function Mark({ size = 32 }: { size?: number }) {
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      <Pixels grid={markGrid} palette={MARK_PAL} />
    </svg>
  );
}
