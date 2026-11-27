// Isometric line drawing: the switchboard above two identical sandboxes, the twin running hot.
const C = Math.cos(Math.PI / 6), S = Math.sin(Math.PI / 6);
const iso = (x: number, y: number, z: number) => [(x - y) * C, (x + y) * S - z] as const;
const pts = (list: (readonly [number, number])[]) => list.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(' ');

interface BoxProps {
  x: number; y: number; z: number; w: number; d: number; h: number;
  className?: string;
  slots?: number;
}

function Box({ x, y, z, w, d, h, className, slots = 0 }: BoxProps) {
  const top = [iso(x, y, z + h), iso(x + w, y, z + h), iso(x + w, y + d, z + h), iso(x, y + d, z + h)];
  const left = [iso(x, y + d, z + h), iso(x + w, y + d, z + h), iso(x + w, y + d, z), iso(x, y + d, z)];
  const right = [iso(x + w, y, z + h), iso(x + w, y + d, z + h), iso(x + w, y + d, z), iso(x + w, y, z)];
  const slotW = w / (slots * 1.5 + 0.5);
  return (
    <g className={className}>
      <polygon points={pts(left)} className="f-left" />
      <polygon points={pts(right)} className="f-right" />
      <polygon points={pts(top)} className="f-top" />
      {Array.from({ length: slots }, (_, i) => {
        const sx = x + slotW * 0.5 + i * slotW * 1.5;
        return <polygon key={i} className="slot" points={pts([iso(sx, y + d, z + h * 0.7), iso(sx + slotW, y + d, z + h * 0.7), iso(sx + slotW, y + d, z + h * 0.3), iso(sx, y + d, z + h * 0.3)])} />;
      })}
    </g>
  );
}

function Grid() {
  const lines = [];
  for (let i = 0; i <= 12; i++) {
    lines.push(<polyline key={`a${i}`} points={pts([iso(i * 30 - 60, -60, 0), iso(i * 30 - 60, 300, 0)])} />);
    lines.push(<polyline key={`b${i}`} points={pts([iso(-60, i * 30 - 60, 0), iso(300, i * 30 - 60, 0)])} />);
  }
  return <g className="iso-grid">{lines}</g>;
}

export function IsoPair({ className }: { className?: string }) {
  const sbTop = iso(110, 70, 160);
  const realTop = iso(40, 150, 40);
  const twinTop = iso(170, 20, 40);
  return (
    <svg className={className} viewBox="-230 -140 470 360" role="img" aria-label="The switchboard sits above two identical sandboxes. The twin glows because the attack is running there.">
      <defs>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="9" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <Grid />
      <polyline className="iso-link" points={pts([sbTop, realTop])} />
      <polyline className="iso-link is-hot" points={pts([sbTop, twinTop])} />
      <Box x={0} y={120} z={0} w={90} d={60} h={34} slots={4} className="iso-real" />
      <Box x={130} y={-10} z={0} w={90} d={60} h={34} slots={4} className="iso-twin" />
      <Box x={70} y={40} z={130} w={80} d={60} h={22} slots={3} className="iso-sb" />
      <text {...xy(iso(-30, 210, -10))} className="iso-label">Real · no network</text>
      <text {...xy(iso(150, 80, -10))} className="iso-label is-hot">Twin · fake internet</text>
      <text {...xy(iso(150, 40, 200))} className="iso-label">Switchboard · control VM</text>
    </svg>
  );
}

const xy = ([x, y]: readonly [number, number]) => ({ x: x.toFixed(1), y: (y + 16).toFixed(1) });
