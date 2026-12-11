import type { Brush } from '../shared/PaintedWorld';
import type { Mark } from '../shared/composition';
import { TAU } from '../shared/composition';
export const INK_CAPACITY = 78;
/** Nested translucent pigment fronts share a coarse contour with finer paper-fiber variation. */
export function pigment(c: Brush, n: Mark, r: number, wet: number) {
  c.fillStyle = n.hex;
  const alpha = c.globalAlpha;
  for (let layer = 0; layer < 4; layer++) {
    const size = r * (1 - layer * 0.155) * (0.52 + 0.48 * wet);
    c.globalAlpha = alpha * (layer === 0 ? 0.11 : 0.19);
    c.beginPath();
    for (let i = 0; i <= 46; i++) {
      const a = (i / 46) * TAU,
        edge =
          1 +
          0.16 * Math.sin(3 * a + n.phase) +
          0.12 * Math.sin(5 * a - n.phase) +
          0.075 * Math.sin(11 * a + layer * 0.5) +
          0.045 * Math.sin(18 * a + n.phase * 2);
      const x = Math.cos(a) * size * edge,
        y = Math.sin(a) * size * edge * 0.68;
      if (i) c.lineTo(x, y);
      else c.moveTo(x, y);
    }
    c.closePath();
    c.fill();
  }
  c.globalAlpha = alpha;
}
