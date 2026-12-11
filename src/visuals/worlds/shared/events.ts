import type { ColorMap } from '../../../mapping/personalMap';
import type { MusicalNoteEvent } from '../../../audio/noteEvents';
import type { FieldInput } from '../../particles';
import type { WorldNote } from '../types';
export const HISTORY = 192;
export function mappedNote(n: MusicalNoteEvent, map: ColorMap, stereo: boolean): WorldNote {
  return { ...n, time: n.startTime, color: map.colorFor(n.timbre, n.midi), pan: stereo ? n.pan : undefined };
}
export function scoreHistory(notes: MusicalNoteEvent[], time: number, map: ColorMap, stereo: boolean) {
  let lo = 0,
    hi = notes.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (notes[mid].startTime <= time) lo = mid + 1;
    else hi = mid;
  }
  return notes.slice(Math.max(0, lo - HISTORY), lo).map((n) => mappedNote(n, map, stereo));
}
export class HeardNotes {
  readonly history: WorldNote[] = [];
  private serial = 0;
  clear() {
    this.history.length = 0;
  }
  detect(input: FieldInput, position: number, generation: number): WorldNote[] {
    if (!input.onset || input.silent || input.midi == null || !input.color) return [];
    const timbre = input.timbre ?? 'piano';
    const note = {
      id: 'heard-' + generation + '-' + this.serial++,
      time: position,
      color: input.color,
      midi: input.midi,
      velocity: Math.min(1, Math.max(0.12, input.rms * 4)),
      pan: input.space?.pan,
      timbre,
      instrument: timbre,
      duration: 0.65,
    };
    this.history.push(note);
    if (this.history.length > HISTORY) this.history.shift();
    return [note];
  }
}
