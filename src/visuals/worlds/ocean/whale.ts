import { clamp } from '../shared/composition';
import type { Easel } from '../shared/PaintedWorld';
export class Whale {
  private next = 16;
  private arrival = -100;
  draw({ c, w, h, t, bass }: Easel) {
    if (t > this.next && (bass > 0.035 || t > this.next + 40)) {
      this.arrival = t;
      this.next = t + 75;
    }
    const progress = (t - this.arrival) / 30;
    if (progress < 0 || progress > 1) return;
    c.save();
    c.translate(w * (-0.22 + progress * 1.5), h * (0.47 + 0.036 * Math.sin(progress * 5)));
    const scale = Math.min(w * 0.0024, 1.55);
    c.scale(scale, scale);
    c.rotate(-0.04);
    c.globalAlpha = 0.55 * clamp(progress * 8) * clamp((1 - progress) * 8);
    c.fillStyle = '#173d4f';
    const tail = Math.sin(t * 1.05) * 6;
    c.beginPath();
    c.moveTo(69, -3);
    c.bezierCurveTo(70, -16, 37, -24, 9, -21);
    c.lineTo(0, -29);
    c.lineTo(-5, -19);
    c.bezierCurveTo(-36, -16, -55, -4, -73, tail - 1);
    c.quadraticCurveTo(-89, tail - 12, -101, tail - 16);
    c.quadraticCurveTo(-98, tail - 2, -76, tail + 5);
    c.quadraticCurveTo(-88, tail + 15, -92, tail + 17);
    c.quadraticCurveTo(-73, tail + 14, -67, tail + 6);
    c.bezierCurveTo(-42, 8, -18, 20, 12, 18);
    c.quadraticCurveTo(5, 32, -11, 36);
    c.quadraticCurveTo(10, 39, 26, 17);
    c.quadraticCurveTo(62, 16, 69, -3);
    c.fill();
    c.restore();
  }
}
