// Isometric line drawing of the deployment, after 20 and 22: the sandbox host VM holding the
// real and twin containers, the control VM running the switchboard, and the models on Vultr
// Serverless Inference. Only the twin glows.

const C = Math.cos(Math.PI / 6), S = Math.sin(Math.PI / 6);
const iso = (x: number, y: number, z: number) => [(x - y) * C, (x + y) * S - z] as const;
type P = readonly [number, number];
const pts = (list: P[]) => list.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(' ');

interface BoxProps { x: number; y: number; z: number; w: number; d: number; h: number; className?: string; slots?: number; wire?: boolean }

function Box({ x, y, z, w, d, h, className, slots = 0, wire = false }: BoxProps) {
  const top = [iso(x, y, z + h), iso(x + w, y, z + h), iso(x + w, y + d, z + h), iso(x, y + d, z + h)];
  const left = [iso(x, y + d, z + h), iso(x + w, y + d, z + h), iso(x + w, y + d, z), iso(x, y + d, z)];
  const right = [iso(x + w, y, z + h), iso(x + w, y + d, z + h), iso(x + w, y + d, z), iso(x + w, y, z)];
  if (wire) {
    const base = [iso(x, y, z), iso(x + w, y, z), iso(x + w, y + d, z), iso(x, y + d, z)];
    const corners: [number, number][] = [[x, y], [x + w, y], [x + w, y + d], [x, y + d]];
    return (
      <g className={className}>
        <polygon points={pts(base)} />
        <polygon points={pts(top)} />
        {corners.map(([a, b], i) => <polyline key={i} points={pts([iso(a, b, z), iso(a, b, z + h)])} />)}
      </g>
    );
  }
  const slotW = slots ? w / (slots * 1.5 + 0.5) : 0;
  return (
    <g className={className}>
      <polygon points={pts(left)} className="f-left" />
      <polygon points={pts(right)} className="f-right" />
      <polygon points={pts(top)} className="f-top" />
      {Array.from({ length: slots }, (_, i) => {
        const sx = x + slotW * 0.5 + i * slotW * 1.5;
        return <polygon key={i} className="slot" points={pts([iso(sx, y + d, z + h * 0.68), iso(sx + slotW, y + d, z + h * 0.68), iso(sx + slotW, y + d, z + h * 0.32), iso(sx, y + d, z + h * 0.32)])} />;
      })}
    </g>
  );
}

function Note({ at, to, label, value, anchor = 'start' }: { at: P; to: P; label: string; value: string; anchor?: 'start' | 'end' }) {
  return (
    <g className="iso-note">
      <polyline points={pts([to, [at[0], at[1] + 12]])} />
      <rect x={to[0] - 2} y={to[1] - 2} width={4} height={4} />
      <text x={at[0]} y={at[1]} textAnchor={anchor} className="n-label">{label}</text>
      <text x={at[0]} y={at[1] + 11} textAnchor={anchor} className="n-value">{value}</text>
    </g>
  );
}

export function IsoPair({ className }: { className?: string }) {
  const real = iso(70, 130, 0), twin = iso(195, 130, 0);
  const hostCorner = iso(0, 170, 80), control = iso(180, -120, 53), models = iso(-60, -175, 49);
  return (
    <svg className={className} viewBox="-250 -235 560 410" role="img" aria-label="The control VM runs the switchboard and the agent service. A separate sandbox host VM runs two containers on the gVisor runtime: the real sandbox with no network, and the twin. The models run on Vultr Serverless Inference.">
      <defs>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="8" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <polyline className="iso-link" points={pts([iso(125, -90, 40), iso(125, 0, 80)])} />
      <polyline className="iso-link" points={pts([iso(70, -125, 53), iso(10, -175, 49)])} />
      <Box x={0} y={0} z={0} w={260} d={170} h={80} wire className="iso-host" />
      <Box x={20} y={60} z={0} w={100} d={70} h={34} slots={4} className="iso-real" />
      <Box x={145} y={60} z={0} w={100} d={70} h={34} slots={4} className="iso-twin" />
      <Box x={70} y={-150} z={40} w={110} d={60} h={26} slots={3} className="iso-sb" />
      <Box x={-60} y={-200} z={40} w={70} d={50} h={18} className="iso-sb" />
      <Note at={[-235, 150]} to={real} label="Real sandbox" value="No network, prize locked" />
      <Note at={[300, 150]} to={twin} label="Twin" value="Fake secrets, logged web traffic" anchor="end" />
      <Note at={[-235, 20]} to={hostCorner} label="Sandbox host" value="One Vultr VM, gVisor runtime" />
      <Note at={[300, -190]} to={control} label="Control VM" value="Switchboard and agent service" anchor="end" />
      <Note at={[-235, -215]} to={models} label="Serverless Inference" value="Agent model and judge" />
    </svg>
  );
}
