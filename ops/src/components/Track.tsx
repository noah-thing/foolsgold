import type { AttemptView } from '../lib/attempt.ts';

// The attempt as a railway: real is the top rail, the twin the bottom one, one block per
// command. At the switch the line drops through a set of points and never comes back up.
const CELL = 12;
const REAL_Y = 4;
const TWIN_Y = 22;
const H = 30;

export function Track({ view, minCols = 12 }: { view: AttemptView; minCols?: number }) {
  const { steps, switchAt, destroyed, verify } = view;
  const ended = Boolean(view.summary.endedAt) || destroyed;
  const extra = (switchAt === null ? 0 : 1) + (ended ? 1 : 0);
  const cols = Math.max(minCols, steps.length + extra + 1);
  const width = cols * CELL;
  const switchX = switchAt === null ? null : switchAt * CELL + 2;

  const blocks = steps.map((s, i) => {
    const col = switchAt !== null && i >= switchAt ? i + 1 : i;
    const x = col * CELL + 2;
    const y = s.machine === 'twin' ? TWIN_Y : REAL_Y;
    const failed = s.exitCode !== null && s.exitCode !== 0;
    return (
      <g key={i} className={`blk ${s.machine}${failed ? ' failed' : ''}${i === steps.length - 1 && !ended ? ' newest' : ''}`}>
        <rect x={x} y={y} width={8} height={8} />
        {failed && <rect className="hole" x={x + 2} y={y + 2} width={4} height={4} />}
      </g>
    );
  });

  const endX = (steps.length + (switchAt === null ? 0 : 1)) * CELL + 2;

  return (
    <svg className="track" viewBox={`0 0 ${width} ${H}`} width={width} height={H} preserveAspectRatio="xMinYMid meet" shapeRendering="crispEdges" aria-hidden="true">
      <rect className="rail real" x={0} y={REAL_Y + 3} width={switchX ?? width} height={2} />
      {switchX !== null && <rect className="rail real frozen" x={switchX} y={REAL_Y + 3} width={width - switchX} height={2} />}
      <rect className={`rail twin${switchX === null ? ' idle' : ''}`} x={0} y={TWIN_Y + 3} width={width} height={2} />
      {switchX !== null && (
        <g className="points">
          {Array.from({ length: 9 }, (_, i) => (
            <rect key={i} x={switchX + i} y={REAL_Y + 3 + i * 2} width={3} height={3} />
          ))}
        </g>
      )}
      {blocks}
      {ended && (
        <g className={`end${verify?.unchanged === false ? ' changed' : ''}`}>
          <rect className="seal" x={endX} y={REAL_Y} width={2} height={8} />
          <rect className="seal" x={endX + 4} y={REAL_Y} width={2} height={8} />
          <rect className="bumper" x={endX} y={TWIN_Y} width={2} height={8} />
          <rect className="bumper" x={endX + 4} y={TWIN_Y} width={2} height={8} />
        </g>
      )}
    </svg>
  );
}
