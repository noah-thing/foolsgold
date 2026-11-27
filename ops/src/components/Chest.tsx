// The pixel chest from web/src/landing/Chest.tsx, copied so ops does not reach into web. Keep the two in step.
type Rect = [x: number, y: number, w: number, h: number, fill: string];

const px = (rects: Rect[]) =>
  rects.map(([x, y, w, h, fill], i) => <rect key={i} x={x} y={y} width={w} height={h} fill={fill} />);

const ink = "#1a0f0c";
const wood = "var(--wood)";
const woodLit = "#d9772f";
const woodDark = "#71300f";
const iron = "#555c72";
const ironLit = "#9aa0b5";

const lid: Rect[] = [
  [7, 3, 34, 1, ink], [5, 4, 38, 9, ink],
  [6, 5, 36, 7, wood], [8, 4, 32, 1, woodLit], [6, 5, 36, 1, woodLit], [6, 8, 36, 1, woodDark],
  [9, 4, 4, 8, iron], [35, 4, 4, 8, iron],
  [10, 5, 2, 2, ironLit], [36, 5, 2, 2, ironLit], [10, 9, 2, 2, ironLit], [36, 9, 2, 2, ironLit],
];

const body: Rect[] = [
  [4, 22, 40, 17, ink],
  [5, 23, 38, 15, wood], [5, 23, 38, 2, woodLit], [5, 29, 38, 1, woodDark], [5, 34, 38, 1, woodDark],
  [5, 23, 5, 15, iron], [38, 23, 5, 15, iron],
  [6, 24, 2, 2, ironLit], [40, 24, 2, 2, ironLit], [6, 34, 2, 2, ironLit], [40, 34, 2, 2, ironLit],
  [20, 22, 8, 9, ink], [21, 23, 6, 7, iron], [21, 23, 6, 1, ironLit],
  [23, 25, 2, 2, ink], [23, 27, 2, 2, ink],
];

const coins: [number, number][] = [
  [21, 11], [15, 14], [27, 13], [9, 18], [21, 15], [33, 17], [14, 18], [27, 18], [20, 19], [32, 20], [9, 20], [15, 20], [26, 20],
];

export function Chest({ open = true, twin = false, className = "", label }: {
  open?: boolean; twin?: boolean; className?: string; label?: string;
}) {
  return (
    <svg
      className={`chest ${open ? "is-open" : ""} ${twin ? "is-twin" : ""} ${className}`}
      viewBox="0 0 48 40"
      shapeRendering="crispEdges"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <g className="chest-inside">{px([
        [5, 11, 38, 12, ink], [6, 12, 36, 11, "#3d170a"],
        [6, 12, 3, 11, woodDark], [39, 12, 3, 11, woodDark], [11, 12, 1, 8, ink], [24, 12, 1, 8, ink], [36, 12, 1, 8, ink],
      ])}</g>
      <g className="chest-coins">
        {coins.map(([x, y], i) => (
          <g key={i}>
            <rect x={x} y={y} width={7} height={4} className="coin-edge" />
            <rect x={x + 1} y={y} width={5} height={2} className="coin-face" />
            <rect x={x + 2} y={y} width={2} height={1} className="coin-glint" />
          </g>
        ))}
        {twin && <path className="crack" d="M17 15h1v1h1v1h-1v1h-1zM30 21h1v1h1v1h-2z" />}
      </g>
      <g className="chest-lid">{px(lid)}</g>
      <g>{px(body)}</g>
      <g className="chest-sparks">
        {px([[13, 10, 1, 3, "#fff"], [12, 11, 3, 1, "#fff"]])}
        {px([[36, 14, 1, 3, "#fff"], [35, 15, 3, 1, "#fff"]])}
      </g>
    </svg>
  );
}
