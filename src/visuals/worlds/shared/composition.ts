import { oklchToHex } from '../../../science/color';
import type { WorldFrame, WorldNote } from '../types';
export const clamp = (v: number, low = 0, high = 1) => Math.max(low, Math.min(high, v));
export const TAU = Math.PI * 2;
export function noise(id: string, salt = 0) {
  let h = 2166136261 ^ Math.imul(salt + 1, 2654435761);
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
export interface Mark extends WorldNote {
  x: number;
  y: number;
  phase: number;
  hex: string;
  born: number;
  priority: number;
  retiredAt?: number;
}
export class Composition {
  readonly marks: Mark[] = [];
  readonly fading: Mark[] = [];
  private sequence = 0;
  private native = false;
  private generation = -1;
  private revision = -1;
  private offset = 0;
  private previous = 0;
  clock = 0;
  constructor(
    readonly capacity: number,
    private accents = false,
  ) {}
  clear() {
    this.marks.length = 0;
    this.fading.length = 0;
    this.sequence = 0;
  }
  advance(f: WorldFrame, retain = false) {
    const track = this.generation !== f.generation;
    const reset =
      track ||
      (f.native && !this.native) ||
      this.revision !== f.revision ||
      f.position + 0.05 < this.previous;
    if (reset) {
      if (track && retain) this.offset = this.clock + 1;
      else {
        this.clear();
        this.offset = 0;
      }
    }
    this.clock = this.offset + f.position;
    this.previous = f.position;
    this.generation = f.generation;
    this.revision = f.revision;
    this.native = f.native;
    if (!f.native) return;
    const notes = reset ? f.history() : f.notes;
    for (const n of notes) {
      const born = this.offset + n.time;
      if (this.marks.some((m) => m.id === n.id && m.born === born)) continue;
      if (this.marks.length === this.capacity) {
        let index = 0;
        if (this.accents) {
          for (let i = 1; i < this.marks.length; i++)
            if (this.marks[i].priority < this.marks[index].priority) index = i;
        }
        const removed = this.marks.splice(index, 1)[0];
        this.fading.push({ ...removed, retiredAt: born });
        if (this.fading.length > 8) this.fading.shift();
      }
      const jitter = noise(n.id);
      const center =
        n.pan === undefined || Math.abs(n.pan) < 0.01
          ? 0.15 + noise(String(n.time), 4) * 0.7
          : 0.5 + n.pan * 0.36;
      const x = clamp(center + (jitter - 0.5) * 0.22, 0.045, 0.955);
      this.marks.push({
        ...n,
        x,
        y: clamp(0.79 - ((n.midi - 40) / 61) * 0.6 + (noise(n.id, 2) - 0.5) * 0.11, 0.12, 0.84),
        born,
        priority: this.sequence++ + n.velocity * this.capacity * 0.35,
        phase: noise(n.id, 3) * TAU,
        hex: oklchToHex(n.color),
      });
    }
  }
}
