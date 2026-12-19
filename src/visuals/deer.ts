/** Gait, ground contact and accent timing for the illustrated fawn rig. */
export type DeerState =
  | 'idle'
  | 'breathing'
  | 'ear twitch'
  | 'looking around'
  | 'walking'
  | 'trotting'
  | 'leaping'
  | 'landing'
  | 'resting';
/** Stride radians per world unit travelled: one gait cycle covers 2π / STRIDE_PER_UNIT. */
export const STRIDE_PER_UNIT = 130;
export class DeerMotion {
  state: DeerState = 'idle';
  x = 0.14;
  facing = 1;
  height = 0;
  stride = 0;
  speed = 0;
  elapsed = 0;
  private lastLeap = -12;
  private age = 0;
  private activity = 0;
  private sinceStep = 0;
  private lastAccent = -Infinity;
  private beat = .55;
  private regularity = 0;
  private enter(next: DeerState) {
    if (next !== this.state) {
      this.state = next;
      this.elapsed = 0;
    }
  }
  step(dt: number, energy: number, accent: boolean, still: boolean, aspect = 1) {
    this.age += dt;
    this.elapsed += dt;
    this.activity = Math.min(4, this.activity * Math.exp(-dt / 1.8) + (accent ? 0.6 : 0));
    if (accent) {
      const interval = this.age - this.lastAccent;
      this.lastAccent = this.age;
      if (interval >= .26 && interval <= 1.2) {
        const consistent = Math.abs(interval - this.beat) < .12;
        this.regularity = consistent ? Math.min(1, this.regularity + .25) : this.regularity * .5;
        this.beat += (interval - this.beat) * .35;
      } else this.regularity = 0;
    }
    let footprint = false;
    if (still) {
      this.enter('resting');
      this.height = 0;
      this.speed = 0;
      return false;
    }
    if (this.state === 'leaping') {
      const p = Math.min(1, this.elapsed / 0.85);
      this.height = Math.sin(Math.PI * p) * 0.19;
      if (p === 1) {
        this.enter('landing');
        footprint = true;
      }
    } else if (this.state === 'landing' && this.elapsed < 0.45) {
      this.height = -0.012 * Math.sin((Math.PI * this.elapsed) / 0.45);
    } else {
      this.height = 0;
      if (accent && energy > 0.3 && this.activity > 1.35 && this.age - this.lastLeap > 8) {
        this.enter('leaping');
        this.lastLeap = this.age;
      } else if (energy > 0.28 && this.activity > 0.7) this.enter('trotting');
      else if (energy > 0.09) this.enter('walking');
      else {
        const poses: DeerState[] = ['idle', 'breathing', 'looking around', 'ear twitch', 'resting'];
        this.enter(poses[Math.floor(this.age / 3) % poses.length]);
      }
    }
    const target =
      this.state === 'leaping'
        ? 0.21
        : this.state === 'trotting'
          ? 0.14
          : this.state === 'walking'
            ? 0.065
            : 0;
    const pace = 1 + this.regularity * (Math.min(1.45, .56 / this.beat) - 1);
    this.speed += (target * pace - this.speed) * (1 - Math.exp(-dt * 4));
    this.x += this.facing * this.speed * dt;
    const bound = aspect * 0.62;
    if (Math.abs(this.x) >= bound) {
      this.x = Math.sign(this.x) * bound;
      this.facing = -Math.sign(this.x);
    }
    const distance = this.speed * dt;
    this.stride += distance * STRIDE_PER_UNIT;
    this.sinceStep += distance;
    if (this.sinceStep > 0.14) {
      footprint = true;
      this.sinceStep = 0;
    }
    return footprint;
  }
}
