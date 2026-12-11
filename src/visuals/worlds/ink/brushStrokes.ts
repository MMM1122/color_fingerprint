import type { Easel } from '../shared/PaintedWorld';
import { clamp, TAU } from '../shared/composition';
import { pigment } from './inkDiffusion';
export function brushStrokes({ c, w, h, f, score }: Easel) {
  for (const n of score.marks) {
    const age = score.clock - n.born,
      wet = 1 - Math.exp(-Math.max(0, age) / (f.reduced ? 3 : 1.5));
    const r = (5 + 11 * n.velocity + (n.timbre === 'voice' ? 8 : 0)) * Math.min(1, w / 480);
    c.save();
    c.translate(w * (0.12 + 0.76 * n.x), h * (0.17 + 0.68 * n.y));
    c.rotate((n.phase - 3) * 0.2);
    c.globalAlpha = clamp(age / 1.05) * f.intensity * (0.87 - 0.14 * wet);
    c.globalCompositeOperation = f.settings.night ? 'screen' : 'multiply';
    if (n.timbre === 'sine') {
      c.strokeStyle = n.hex;
      c.lineWidth = 0.95;
      for (let i = 1; i < 4; i++) {
        c.beginPath();
        c.ellipse(0, 0, r * (i * 0.53 + wet), r * (i * 0.12 + wet * 0.2), -0.12, 0, TAU);
        c.stroke();
      }
    } else if (n.timbre === 'strings' || n.duration > 1.5 || n.midi < 53) {
      c.fillStyle = n.hex;
      const len = (1.3 + wet) * r * (n.midi < 53 ? 3.2 : 2.5),
        thick = n.midi < 53 ? r * 0.53 : r * 0.2;
      c.beginPath();
      c.moveTo(-len * 0.48, thick);
      c.bezierCurveTo(-len * 0.05, -thick * 3, len * 0.26, thick * 2, len * 0.68, -thick * 0.8);
      c.bezierCurveTo(len * 0.29, thick * 2.9, -len * 0.11, -thick * 1.75, -len * 0.48, thick);
      c.fill();
      c.lineWidth = 0.55;
      c.strokeStyle = n.hex;
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.moveTo(-len * 0.47, thick + i);
        c.bezierCurveTo(
          0,
          -thick * (2 + i * 0.2),
          len * 0.2,
          thick * 2.2,
          len * (0.54 + 0.06 * i),
          -thick * 0.4 + i * 0.3,
        );
        c.stroke();
      }
    } else {
      pigment(c, n, r, wet);
      if (n.midi > 70) {
        for (let i = 0; i < 3; i++) {
          c.rotate(0.72);
          c.beginPath();
          c.moveTo(r * 0.5, 0);
          c.quadraticCurveTo(r * 1.6, -r * 0.5, r * 2.1, -r * 0.2);
          c.quadraticCurveTo(r * 1.3, r * 0.2, r * 0.5, 0);
          c.fill();
        }
      }
    }
    c.restore();
  }
}
