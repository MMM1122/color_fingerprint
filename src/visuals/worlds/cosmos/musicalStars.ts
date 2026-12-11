import { clamp, TAU } from '../shared/composition';
import { type Easel, ellipse, glow } from '../shared/PaintedWorld';
export const STAR_CAPACITY = 128;
export function musicalStars({ c, w, h, score, f }: Easel) {
  for (const n of score.marks) {
    const age = Math.max(0, score.clock - n.born),
      size = (1.3 + n.velocity * 3.1) * Math.min(1, w / 500);
    const alpha = clamp(age / (f.reduced ? 1.4 : 0.45)),
      recent = clamp(1 - age / (2.5 + Math.min(5, n.duration)));
    const x = n.x * w,
      y = n.y * h;
    c.save();
    c.globalAlpha = f.intensity * alpha * (0.68 + recent * 0.32);
    glow(c, x, y, size * (4 + 2 * recent), n.hex, 0.6);
    c.fillStyle = n.hex;
    ellipse(c, x, y, size, size);
    if (n.velocity > 0.53) {
      c.strokeStyle = n.hex + 'ba';
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(x - size * 2.9, y);
      c.lineTo(x + size * 2.9, y);
      c.moveTo(x, y - size * 3);
      c.lineTo(x, y + size * 3);
      c.stroke();
    }
    if (recent > 0) {
      c.globalAlpha *= recent;
      if (n.timbre === 'sine') {
        c.strokeStyle = n.hex + '8c';
        c.beginPath();
        c.ellipse(x, y, size * (3 + age), size * (1.2 + age * 0.35), n.phase, 0, TAU);
        c.stroke();
      } else if (n.timbre === 'strings') {
        c.strokeStyle = n.hex + '77';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x, y);
        c.bezierCurveTo(x - 32, y + 2, x - 24, y + 24, x - 55 - age * 3, y + 20);
        c.stroke();
      } else if (n.timbre === 'voice') {
        glow(c, x + size * 2, y - size, size * (8 + age * 2), n.hex, 0.45);
      } else if (!f.reduced && n.velocity > 0.55) {
        const travel = age * 8;
        c.strokeStyle = n.hex + '99';
        c.beginPath();
        c.moveTo(x + travel, y - travel * 0.48);
        c.lineTo(x + travel - 16, y - travel * 0.48 + 8);
        c.stroke();
      }
      if (n.velocity > 0.78) glow(c, x, y, size * (8 + age), n.hex, 0.35);
    }
    c.restore();
  }
}
