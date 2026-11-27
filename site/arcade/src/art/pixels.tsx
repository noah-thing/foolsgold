// A tiny pixel painter. Sprites are painted into a grid of palette keys, then drawn as SVG
// rects with each horizontal run merged, so a 160 px wide scene stays a few hundred nodes.

export type Palette = Record<string, string>;

export class Grid {
  readonly cells: (string | null)[];
  constructor(readonly w: number, readonly h: number) {
    this.cells = new Array(w * h).fill(null);
  }
  set(x: number, y: number, c: string | null) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.cells[y * this.w + x] = c;
  }
  get(x: number, y: number) {
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.cells[y * this.w + x]!;
  }
  rect(x: number, y: number, w: number, h: number, c: string | null) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }
  /** Paints a hand-drawn map. Spaces and dots are see-through. */
  map(rows: string[], x = 0, y = 0) {
    rows.forEach((row, j) => [...row].forEach((ch, i) => ch !== ' ' && ch !== '.' && this.set(x + i, y + j, ch)));
  }
  /** Outlines every filled cell's empty neighbours with `c`. */
  outline(c: string) {
    const add: [number, number][] = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++)
        if (!this.get(x, y) && (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1))) add.push([x, y]);
    for (const [x, y] of add) this.set(x, y, c);
  }
}

export function Pixels({ grid, palette, x = 0, y = 0, className, swap }: { grid: Grid; palette: Palette; x?: number; y?: number; className?: string; swap?: Palette }) {
  const pal = swap ? { ...palette, ...swap } : palette;
  const rects: JSX.Element[] = [];
  for (let j = 0; j < grid.h; j++) {
    let i = 0;
    while (i < grid.w) {
      const c = grid.cells[j * grid.w + i];
      if (!c) {
        i++;
        continue;
      }
      let run = 1;
      while (i + run < grid.w && grid.cells[j * grid.w + i + run] === c) run++;
      const fill = pal[c];
      if (fill) rects.push(<rect key={`${i}-${j}`} x={x + i} y={y + j} width={run} height={1} fill={fill} />);
      i += run;
    }
  }
  return <g className={className}>{rects}</g>;
}
