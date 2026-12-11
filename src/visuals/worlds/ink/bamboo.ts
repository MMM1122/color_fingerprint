import type { Easel } from '../shared/PaintedWorld';
export function bamboo({ c, w, h, t, energy, f }: Easel) {
  c.save();
  c.translate(w * 0.985, h * 0.92);
  const s = Math.min(w * 0.0018, 0.88);
  c.scale(s, s);
  c.strokeStyle = f.settings.night ? '#819798' : '#405b52';
  c.fillStyle = c.strokeStyle;
  c.globalAlpha = 0.65;
  for (let j = 0; j < 3; j++) {
    let x = j * 13,
      y = 3;
    for (let i = 0; i < 6; i++) {
      const dx = -9 - j * 4 + Math.sin(t * 0.22 + i * 0.5 + j) * (1 + 2 * energy),
        dy = -30 - i;
      c.lineWidth = 4 - i * 0.52;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + dx * 0.26, y + dy * 0.48, x + dx, y + dy);
      c.stroke();
      x += dx;
      y += dy - 2;
      if (i > 1)
        for (let k = 0; k < 4; k++) {
          const vx = -14 + k * 7,
            vy = -16 + Math.sin(k + j + i) * 10;
          c.beginPath();
          c.moveTo(x, y);
          c.quadraticCurveTo(x + vx * 0.3 - 3, y + vy * 0.76, x + vx, y + vy);
          c.quadraticCurveTo(x + vx * 0.82 + 1, y + vy * 0.47, x, y);
          c.fill();
        }
    }
  }
  c.restore();
}
