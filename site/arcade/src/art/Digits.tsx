// Scoreboard numerals: a 5 x 7 bitmap face with a one-pixel drop shadow, so numbers on the
// board read like an arcade high-score table at any size.

const FACE: Record<string, string[]> = {
  '0': ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  '3': ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
};

export function Digits({ value, className = '', label }: { value: string; className?: string; label?: string }) {
  const chars = [...value].filter((c) => FACE[c]);
  const w = chars.length * 6 - 1;
  const cells: { x: number; y: number }[] = [];
  chars.forEach((c, n) =>
    FACE[c]!.forEach((row, y) => [...row].forEach((p, x) => p === '#' && cells.push({ x: n * 6 + x, y }))),
  );
  return (
    <svg className={`digits ${className}`} viewBox={`0 0 ${w + 1} 8`} shapeRendering="crispEdges" role="img" aria-label={label ?? value}>
      {cells.map(({ x, y }) => <rect key={`s${x}-${y}`} x={x + 1} y={y + 1} width={1} height={1} className="digits-shadow" />)}
      {cells.map(({ x, y }) => <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} className={y < 2 ? 'digits-lit' : 'digits-face'} />)}
    </svg>
  );
}
