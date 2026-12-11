import { ellipse, glow, type Easel } from '../shared/PaintedWorld';
import { TAU } from '../shared/composition';
export class Planets {
  private orbit = 0;
  step(dt: number, bass: number, reduced: boolean) {
    this.orbit += dt * (reduced ? 0.09 : 1) * (0.055 + 0.035 * bass);
  }
  draw({ c, w, h, t, f }: Easel) {
    const cx = w * 0.72,
      cy = h * 0.31,
      r = Math.min(w * 0.091, 46);
    c.save();
    c.translate(cx, cy);
    c.rotate(-0.26);
    const ring = (front: boolean) => {
      for (let i = 0; i < 9; i++) {
        c.strokeStyle = i % 3 ? '#b2a6bc76' : '#ddd5dca1';
        c.lineWidth = r * 0.015 + (i % 3) * 0.1;
        c.beginPath();
        c.ellipse(
          0,
          0,
          r * (1.35 + i * 0.055),
          r * (0.29 + i * 0.014),
          0,
          front ? 0 : Math.PI,
          front ? Math.PI : TAU,
        );
        c.stroke();
      }
    };
    ring(false);
    glow(c, -r * 0.1, -r * 0.1, r * 1.22, '#b3b3de', 0.17);
    c.save();
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    c.clip();
    const g = c.createLinearGradient(-r, -r, r, r);
    g.addColorStop(0, '#e0cdb9');
    g.addColorStop(0.35, '#aa9ba5');
    g.addColorStop(0.68, '#635e79');
    g.addColorStop(1, '#242b46');
    c.fillStyle = g;
    c.fillRect(-r, -r, r * 2, r * 2);
    for (let i = 0; i < 32; i++) {
      const y = r * (-1 + i / 16);
      c.strokeStyle = i % 3 ? '#4444604d' : '#ecceaa6b';
      c.lineWidth = ((1.2 + 0.8 * Math.sin(i)) * r) / 30;
      c.beginPath();
      c.moveTo(-r, y);
      c.bezierCurveTo(
        -r * 0.6,
        y + r * 0.24,
        r * 0.3,
        y + r * (0.22 + 0.04 * Math.sin(this.orbit + i)),
        r,
        y + r * 0.09,
      );
      c.stroke();
    }
    const shade = c.createRadialGradient(-r * 0.57, -r * 0.44, r * 0.12, -r * 0.55, -r * 0.36, r * 1.7);
    shade.addColorStop(0, '#e0daef00');
    shade.addColorStop(0.55, '#20213929');
    shade.addColorStop(1, '#060b1cf2');
    c.fillStyle = shade;
    c.fillRect(-r, -r, 2 * r, 2 * r);
    c.restore();
    ring(true);
    for (let i = 0; i < 2; i++) {
      const a = this.orbit * (1 + i * 0.3) + 2.2 * i;
      c.fillStyle = i ? '#b4b1c1' : '#c0b9a6';
      ellipse(
        c,
        Math.cos(a) * r * (2.2 + i * 0.3),
        Math.sin(a) * r * (0.6 + i * 0.23),
        r * (0.066 + i * 0.013),
        r * 0.069,
      );
    }
    if (f.held.length >= 3) {
      c.strokeStyle = '#b9c8de38';
      c.beginPath();
      c.ellipse(0, 0, r * 2.6, r * 0.7, 0.22, 0, TAU);
      c.stroke();
    }
    c.restore();
    for (let i = 0; i < 34 * f.budget; i++) {
      const x = ((i * 0.754877 + t * 0.00024 * (1 + (i % 3))) % 1) * w,
        y = ((i * 0.56984 + 0.18) % 1) * h;
      c.fillStyle = i % 3 ? '#b7b2dc78' : '#ded9efb8';
      ellipse(c, x, y, 0.55 + (i % 3) * 0.34, 0.55 + (i % 3) * 0.34);
    }
  }
}
