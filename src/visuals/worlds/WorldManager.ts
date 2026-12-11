import type { Group, Scene } from 'three';
import type { Environment, World, WorldFactory, WorldFrame } from './types';

/** Install completed loads only at a frame boundary. Late loads own and dispose their resources. */
export class WorldManager {
  active: World | null = null;
  requested?: Environment;
  private ready: World | null | undefined;
  private ticket = 0;
  failed = false;
  constructor(
    private host: Pick<Scene, 'add' | 'remove'>,
    private lookup: (id: Environment) => WorldFactory | undefined,
  ) {}
  select(id: Environment) {
    if (id === this.requested) return;
    this.requested = id;
    const ticket = ++this.ticket;
    this.failed = false;
    this.ready?.dispose();
    this.ready = undefined;
    if (id === this.active?.id) return;
    const factory = this.lookup(id);
    if (!factory) {
      this.ready = null;
      return;
    }
    void factory()
      .then((world) => {
        if (ticket === this.ticket) this.ready = world;
        else world.dispose();
      })
      .catch(() => {
        if (ticket === this.ticket) {
          this.failed = true;
        }
      });
  }
  commit(beforeSwap: (previous: Group | undefined) => void) {
    if (this.ready === undefined) return;
    beforeSwap(this.active?.group);
    this.release();
    this.active = this.ready;
    this.ready = undefined;
    if (this.active) this.host.add(this.active.group);
  }
  update(frame: WorldFrame) {
    this.active?.update(frame);
  }
  private release() {
    if (this.active) {
      this.host.remove(this.active.group);
      this.active.dispose();
      this.active = null;
    }
  }
  dispose() {
    this.ticket++;
    this.ready?.dispose();
    this.ready = undefined;
    this.release();
  }
}
