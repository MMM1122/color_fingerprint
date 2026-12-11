import { paintedWorld, glow } from '../shared/PaintedWorld';
import { jellyfish, JELLY_LIMIT } from './jellyfish';
import { FishSchool } from './fishSchool';
import { Whale } from './whale';
export function create() {
  const school = new FishSchool(),
    whale = new Whale();
  return paintedWorld('ocean', {
    capacity: JELLY_LIMIT,
    attach: (g) => g.add(school.mesh),
    update: (f, t, e, b) => school.step(f, t, e, b),
    dispose: () => school.dispose(),
    draw(e) {
      const { c, w, h, t, energy, bass } = e;
      for (let i = 0; i < 26 * e.f.budget; i++) {
        const x = ((i * 0.38197 + t * (0.001 + bass * 0.001)) % 1) * w,
          y = ((i * 0.61803 + t * 0.0016) % 1) * h;
        glow(c, x, y, 1.4 + (i % 4) * 0.65, '#bfefe6', 0.38);
      }
      c.save();
      c.strokeStyle = '#a8eed51c';
      for (let i = 0; i < 9; i++) {
        c.beginPath();
        for (let j = 0; j <= 28; j++) {
          const x = (w * j) / 28,
            y = h * (0.85 + 0.065 * Math.sin(j * 0.55 + i * 1.91 + t * 0.12) + 0.018 * Math.cos(j + i));
          if (j) c.lineTo(x, y);
          else c.moveTo(x, y);
        }
        c.stroke();
      }
      c.restore();
      glow(c, w * 0.14, h * 0.91, h * 0.16, '#9adbca', 0.06 + energy * 0.15);
      whale.draw(e);
      jellyfish(e);
    },
  });
}
