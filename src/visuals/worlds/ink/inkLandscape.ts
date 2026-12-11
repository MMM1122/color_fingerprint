import { type Easel, glow } from '../shared/PaintedWorld';
import { cranes } from './cranes';
import { bamboo } from './bamboo';
export function landscape(e: Easel) {
  const { c, w, h, t } = e;
  glow(
    c,
    w * (0.47 + 0.09 * Math.sin(t * 0.037)),
    h * 0.53,
    h * 0.34,
    '#d4d8cd',
    e.f.settings.night ? 0.035 : 0.12,
  );
  c.save();
  c.strokeStyle = e.f.settings.night ? '#a4b4b121' : '#6c898637';
  c.lineWidth = 0.7;
  for (let i = 0; i < 12; i++) {
    const x = w * (0.32 + ((i * 0.117) % 0.48)),
      y = h * (0.69 + ((i * 0.034) % 0.17));
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + 8, y - 1.5, x + 14 + 4 * Math.sin(t * 0.23 + i), y);
    c.stroke();
  }
  c.restore();
  cranes(e);
  bamboo(e);
}
