import { paintedWorld, glow, ellipse } from '../shared/PaintedWorld';
import { plants } from './plantGrowth';
import { PLANT_CAPACITY } from './seeds';
export function create() {
  return paintedWorld('garden', {
    capacity: PLANT_CAPACITY,
    preserveAccents: true,
    draw(e) {
      const { w, h, c, t, f } = e;
      for (let i = 0; i < 15 * f.budget; i++) {
        const x = ((i * 0.618 + t * 0.002) % 1) * w,
          y = (0.28 + ((i * 0.283 + t * 0.001) % 0.58)) * h;
        if (i % 3 === 0) glow(c, x, y, 3.8, '#ffeaa3', 0.4);
        else {
          c.fillStyle = '#e8e7c5a3';
          ellipse(c, x, y, 1.7, 0.68, Math.sin(t * 0.22 + i));
        }
      }
      if (f.native) plants(e);
    },
  });
}
