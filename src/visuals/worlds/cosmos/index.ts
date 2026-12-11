import { paintedWorld, glow } from '../shared/PaintedWorld';
import { Planets } from './planets';
import { drawLinks } from './melodyConstellations';
import { musicalStars, STAR_CAPACITY } from './musicalStars';
export function create() {
  const planets = new Planets();
  return paintedWorld('cosmos', {
    capacity: STAR_CAPACITY,
    update: (f, _t, _e, bass) => planets.step(f.dt, bass, f.reduced),
    draw(e) {
      glow(e.c, e.w * (0.76 + 0.035 * Math.sin(e.t * 0.022)), e.h * 0.42, e.h * 0.34, '#a99fc8', 0.09);
      planets.draw(e);
      if (e.f.native) {
        drawLinks(e);
        musicalStars(e);
      }
    },
  });
}
