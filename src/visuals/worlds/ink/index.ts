import { paintedWorld } from '../shared/PaintedWorld';
import { landscape } from './inkLandscape';
import { brushStrokes } from './brushStrokes';
import { INK_CAPACITY } from './inkDiffusion';
export function create() {
  return paintedWorld('ink', {
    capacity: INK_CAPACITY,
    draw(e) {
      landscape(e);
      if (e.f.native) brushStrokes(e);
    },
  });
}
