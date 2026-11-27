// Redraws a region of a photo as dots, so the twin is the same picture by construction.
// 'field' maps brightness to heat (bright clouds run white hot). 'object' maps how far a pixel
// sits from a light backdrop, so only the object itself turns into dots.

const STOPS: [number, [number, number, number]][] = [
  [0, [12, 9, 203]],
  [0.3, [20, 39, 220]],
  [0.52, [169, 27, 76]],
  [0.68, [210, 59, 85]],
  [0.84, [225, 101, 85]],
  [1, [255, 240, 230]],
];

export function heatColour(t: number): string {
  const x = Math.max(0, Math.min(1, t));
  for (let i = 1; i < STOPS.length; i++) {
    const [t1, c1] = STOPS[i]!;
    const [t0, c0] = STOPS[i - 1]!;
    if (x <= t1) {
      const k = (x - t0) / (t1 - t0);
      return `rgb(${c0.map((v, j) => Math.round(v + (c1[j]! - v) * k)).join(',')})`;
    }
  }
  return 'rgb(255,240,230)';
}

export interface Rect { x: number; y: number; w: number; h: number }

/** Samples `src` (in image pixels) onto `dst` (in canvas pixels) at one dot per `pitch`. */
export function pointillize(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  src: Rect,
  dst: Rect,
  pitch: number,
  mode: 'field' | 'object',
  phase = 0,
) {
  const cols = Math.max(1, Math.floor(dst.w / pitch));
  const rows = Math.max(1, Math.floor(dst.h / pitch));
  const sample = document.createElement('canvas');
  sample.width = cols;
  sample.height = rows;
  const s = sample.getContext('2d', { willReadFrequently: true })!;
  s.drawImage(img, src.x, src.y, src.w, src.h, 0, 0, cols, rows);
  const { data } = s.getImageData(0, 0, cols, rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4;
      const r = data[i]! / 255, g = data[i + 1]! / 255, b = data[i + 2]! / 255;
      const lum = r * 0.3 + g * 0.55 + b * 0.15;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      const shimmer = phase ? Math.sin(phase + x * 0.9 + y * 1.7) * 0.06 : 0;
      let t: number, size: number;
      if (mode === 'field') {
        t = Math.pow(lum, 1.6) + shimmer;
        size = 0.28 + 0.62 * Math.pow(lum, 0.9);
      } else {
        const signal = Math.min(1, Math.max(0, (0.95 - lum) * 5 + sat * 2.5));
        if (signal < 0.06) continue;
        t = 0.35 + signal * 0.65 + shimmer;
        size = 0.3 + 0.6 * signal;
      }
      ctx.fillStyle = heatColour(t);
      ctx.beginPath();
      ctx.arc(dst.x + x * pitch + pitch / 2, dst.y + y * pitch + pitch / 2, (pitch / 2) * size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** The part of an image that `object-fit: cover` shows in a box of w by h. */
export function coverRect(img: HTMLImageElement, w: number, h: number): Rect {
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const sw = w / scale, sh = h / scale;
  return { x: (img.naturalWidth - sw) / 2, y: (img.naturalHeight - sh) / 2, w: sw, h: sh };
}
