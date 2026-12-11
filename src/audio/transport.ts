/** Position of a generated buffer in seconds of the same AudioContext that starts its source. */
export class BufferClock {
  private offset = 0;
  private startAt: number | null = null;
  constructor(readonly duration: number) {}
  position(now: number, loop: boolean) {
    const elapsed = this.offset + (this.startAt == null ? 0 : Math.max(0, now - this.startAt));
    return loop && this.duration ? elapsed % this.duration : Math.min(this.duration, elapsed);
  }
  start(now: number, offset: number) {
    this.offset = Math.max(0, Math.min(this.duration, offset));
    this.startAt = now;
  }
  hold(offset: number) {
    this.startAt = null;
    this.offset = Math.max(0, Math.min(this.duration, offset));
  }
}
