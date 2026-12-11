import { Forest } from '../../forest';
import type { World } from '../types';
export async function create(): Promise<World> {
  const forest = new Forest();
  return {
    id: 'forest',
    group: forest.group,
    reset() {},
    dispose: () => forest.dispose(),
    update: (f) => forest.step(f.field, f.input, f.dt, f.settings, f.width, f.budget),
  };
}
