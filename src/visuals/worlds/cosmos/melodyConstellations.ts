import { CONSTELLATION } from '../../constellation';
import type { Mark } from '../shared/composition';
import { clamp } from '../shared/composition';
import type { Easel } from '../shared/PaintedWorld';
export function connected(a: Mark, b: Mark) {
  return b.time >= a.time && b.time - a.time < CONSTELLATION.breakAfter;
}
export function drawLinks({ c, w, h, score }: Easel) {
  const stars = score.marks;
  for (let i = 1; i < stars.length; i++) {
    const a = stars[i - 1],
      b = stars[i];
    if (!connected(a, b)) continue;
    const v = clamp((score.clock - b.born) / CONSTELLATION.drawSeconds);
    c.strokeStyle = b.hex + '55';
    c.lineWidth = 0.8;
    c.beginPath();
    c.moveTo(a.x * w, a.y * h);
    c.lineTo((a.x + (b.x - a.x) * v) * w, (a.y + (b.y - a.y) * v) * h);
    c.stroke();
  }
}
