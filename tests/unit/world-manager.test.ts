import { expect, it } from 'vitest';
import { Group, Scene } from 'three';
import { WorldManager } from '../../src/visuals/worlds/WorldManager';
import type { World, WorldId } from '../../src/visuals/worlds/types';
it('retains the active group while loading and disposes superseded loads and active worlds once', async () => {
  const pending = new Map<string, (w: World) => void>(),
    released: string[] = [];
  const scene = new Scene(),
    manager = new WorldManager(scene, (id) => () => new Promise((resolve) => pending.set(id, resolve)));
  async function finish(id: WorldId) {
    pending.get(id)!({
      id,
      group: new Group(),
      update() {},
      reset() {},
      dispose() {
        released.push(id);
      },
    });
    await Promise.resolve();
    manager.commit(() => {});
  }
  manager.select('forest');
  await finish('forest');
  manager.select('ocean');
  manager.select('ink');
  await finish('ocean');
  expect(manager.active?.id).toBe('forest');
  await finish('ink');
  expect(scene.children).toHaveLength(1);
  manager.select('garden');
  manager.dispose();
  await finish('garden');
  expect(released).toEqual(['ocean', 'forest', 'ink', 'garden']);
  expect(scene.children).toHaveLength(0);
});
