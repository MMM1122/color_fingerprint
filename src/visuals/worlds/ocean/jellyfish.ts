import { clamp, TAU } from '../shared/composition';
import type { Brush, Easel } from '../shared/PaintedWorld';
import { glow } from '../shared/PaintedWorld';
export const JELLY_LIMIT = 18;
function medusa(c: Brush, x: number, y: number, r: number, t: number, hex: string, a: number) {
  c.save();
  c.translate(x, y);
  c.rotate(Math.sin(t * 0.32) * 0.14);
  c.scale(r, r);
  c.globalAlpha *= a;
  const pulse = 1 + 0.065 * Math.sin(t);
  c.scale(pulse, 1 / pulse);
  const bell = c.createRadialGradient(-0.16, -0.46, 0.04, 0, -0.2, 1.1);
  bell.addColorStop(0, '#e9f7fcad');
  bell.addColorStop(0.38, hex + '65');
  bell.addColorStop(0.82, hex + '29');
  bell.addColorStop(1, hex + 'b0');
  c.fillStyle = bell;
  c.strokeStyle = hex + 'a6';
  c.lineWidth = 0.028;
  c.beginPath();
  c.moveTo(-1, 0);
  c.bezierCurveTo(-0.97, -1.23, 0.94, -1.27, 1, 0);
  for (let i = 1; i <= 8; i++) {
    const x = 1 - i * 0.25;
    c.quadraticCurveTo(x + 0.125, 0.16 + Math.sin(i + t) * 0.04, x, 0);
  }
  c.fill();
  c.stroke();
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.23;
    c.beginPath();
    c.moveTo(0, -0.86);
    c.quadraticCurveTo(x * 0.85, -0.62, x, 0.01);
    c.strokeStyle = hex + '4c';
    c.stroke();
    c.beginPath();
    c.moveTo(x, 0.02);
    const length = 1.2 + 0.95 * (1 - Math.abs(x)) + 0.2 * Math.sin(i * 2.2);
    for (let j = 1; j <= 12; j++) {
      const v = j / 12;
      c.lineTo(x * (1 - v * 0.45) + Math.sin(t * 0.8 + i * 0.62 + v * 6) * v * 0.37, v * length);
    }
    c.lineWidth = i % 2 === 0 ? 0.036 : 0.016;
    c.strokeStyle = hex + '99';
    c.stroke();
  }
  c.restore();
}
export function jellyfish({ c, w, h, t, f, score }: Easel) {
  const scale = Math.min(w, h) / 640;
  for (let i = 0; i < 4; i++) {
    const phase = i * 2.48,
      x = w * (0.16 + i * 0.225 + 0.028 * Math.sin(t * 0.064 + phase));
    medusa(
      c,
      x,
      h * (0.28 + 0.18 * Math.sin(t * 0.075 + phase)),
      (14 + i * 3) * scale,
      t * 0.82 + phase,
      '#aacbd6',
      0.62,
    );
  }
  if (!f.native) return;
  const visible = score.marks.slice(-Math.floor(JELLY_LIMIT * f.budget));
  for (const m of visible) {
    const age = score.clock - m.born,
      life = 5 + Math.min(7, m.duration);
    if (age < 0 || age > life) continue;
    const alpha = clamp(age / (f.reduced ? 1.4 : 0.65)) * clamp((life - age) / 2) * f.intensity;
    const x = w * m.x + Math.sin(m.phase + t * 0.24) * 6 * scale,
      y = h * m.y - age * (f.reduced ? 0.4 : 2);
    const r = (10 + clamp((83 - m.midi) / 45) * 20) * scale;
    c.save();
    c.globalAlpha = alpha;
    if (m.timbre === 'piano') {
      medusa(c, x, y, r, t + m.phase, m.hex, 0.6 + m.velocity * 0.35);
      for (let j = 0; j < (m.velocity > 0.7 ? 5 : 2); j++) {
        c.strokeStyle = m.hex + '75';
        c.beginPath();
        c.arc(x + Math.sin(m.phase + j) * r * 1.6, y - age * (3 + j) - j * 5, r * (0.08 + j * 0.02), 0, TAU);
        c.stroke();
      }
    } else if (m.timbre === 'sine') {
      c.strokeStyle = m.hex + 'a5';
      for (let j = 1; j < 4; j++) {
        c.beginPath();
        c.ellipse(x, y, r * (j * 0.42 + age * 0.25), r * (j * 0.13 + age * 0.09), -0.15, 0, TAU);
        c.stroke();
      }
    } else if (m.timbre === 'strings') {
      for (let j = 0; j < 3; j++) {
        c.strokeStyle = m.hex + (j ? '64' : 'b8');
        c.beginPath();
        c.moveTo(x - 2 * r, y + j * 3);
        c.bezierCurveTo(x - r, y - 2 * r, x + r, y + 2 * r, x + r * (1.4 + age * 0.12), y - r * 0.4 + j * 2);
        c.stroke();
      }
    } else
      for (let j = 0; j < 13; j++)
        glow(
          c,
          x + (Math.cos(j * 2.4 + m.phase) * r * Math.sqrt(j)) / 2,
          y + (Math.sin(j * 2.4 + m.phase) * r * Math.sqrt(j)) / 2,
          r * 0.28,
          m.hex,
          0.7,
        );
    c.restore();
  }
}
