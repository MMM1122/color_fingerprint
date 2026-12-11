import { ellipse, type Easel } from '../shared/PaintedWorld';
import { clamp } from '../shared/composition';
export function cranes({ c, w, h, t, energy, f }: Easel) {
  for (let i = 0; i < 3; i++) {
    const phase = (t * 0.008 + i * 0.035 + 0.18) % 1,
      settle = clamp((phase - 0.74) / 0.12) * clamp((1 - phase) / 0.06);
    const x = w * (0.13 + phase * 0.81) - i * 9,
      y = h * (0.37 + Math.sin(phase * 5 + i * 0.22) * 0.046 + settle * 0.29) + i * 6;
    const flap = Math.sin(t * (1.45 + energy * 0.35) + i * 0.68) * (1 - settle) * (f.held.length ? 0.38 : 1);
    c.save();
    c.translate(x, y);
    const s = Math.min(0.94, w / 700) * (1 - i * 0.16);
    c.scale(s, s);
    c.rotate(-0.085 + settle * 0.09);
    c.lineCap = 'round';
    c.fillStyle = '#7d8580';
    c.beginPath();
    c.moveTo(-1, 0);
    c.quadraticCurveTo(-8, -8 - flap * 9, -18, -12 - flap * 8);
    c.quadraticCurveTo(-12, 2, 1, 2);
    c.fill();
    c.fillStyle = '#d7d6c6';
    ellipse(c, 0, 1, 8, 2.8, -0.07);
    c.strokeStyle = '#737d75';
    c.lineWidth = 1.45;
    c.beginPath();
    c.moveTo(4, 0.8);
    c.bezierCurveTo(12, 1, 11, -4, 16, -3);
    c.stroke();
    c.fillStyle = '#9b5146';
    ellipse(c, 16, -3, 1.9, 1.2);
    c.fillStyle = '#4c5651';
    c.beginPath();
    c.moveTo(17, -3.4);
    c.lineTo(22, -3);
    c.lineTo(17, -2.5);
    c.fill();
    c.strokeStyle = '#535e58';
    c.lineWidth = 0.8;
    for (let j = 0; j < 2; j++) {
      c.beginPath();
      c.moveTo(-4 + j, 2);
      c.lineTo(-14 + j * 3 + settle * 9, 4 + settle * 10);
      c.stroke();
    }
    c.fillStyle = '#595f5b';
    c.beginPath();
    c.moveTo(3, 0);
    c.quadraticCurveTo(-3, -9 - flap * 11, -11, -12 - flap * 11);
    c.lineTo(-17, -13 - flap * 9);
    c.quadraticCurveTo(-10, -1, 0, 2);
    c.fill();
    c.restore();
  }
}
