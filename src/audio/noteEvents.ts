import type { Timbre } from '../types';
import type { ColorMap } from '../mapping/personalMap';
import type { FieldInput } from '../visuals/particles';
import { composition, panFor, type GeneratedTrackId } from './tracks';

export interface MusicalNoteEvent {
  id: string;
  startTime: number;
  duration: number;
  midi: number;
  velocity: number;
  instrument: string;
  pan?: number;
  /** One of the four calibrated classes, also used to voice experimental MIDI playback. */
  timbre: Timbre;
}

export function scoreFor(id: GeneratedTrackId): MusicalNoteEvent[] {
  return composition(id).map((n, i) => ({
    id: id + '-' + i,
    startTime: n.t,
    duration: n.dur,
    midi: n.midi,
    velocity: n.vel,
    instrument: n.timbre,
    timbre: n.timbre,
    pan: panFor(n.timbre, n.midi),
  }));
}

export function noteInput(note: MusicalNoteEvent, map: ColorMap, stereo: boolean): FieldInput {
  return {
    color: map.colorFor(note.timbre, note.midi),
    midi: note.midi,
    timbre: note.timbre,
    rms: note.velocity * 0.25,
    timestamp: note.startTime,
    duration: note.duration,
    onset: true,
    silent: false,
    flatness: 0,
    confidence: 1,
    space: stereo && note.pan != null ? { pan: note.pan, width: 0 } : null,
  };
}

/** One cursor per source. All simultaneous entries cross the same playback-clock boundary. */
export class NoteTimeline {
  readonly notes: MusicalNoteEvent[];
  readonly active = new Map<string, MusicalNoteEvent>();
  private cursor = 0;
  private previous = -1;
  constructor(notes: MusicalNoteEvent[]) {
    this.notes = [...notes].sort((a, b) => a.startTime - b.startTime);
  }
  reset() {
    this.cursor = 0;
    this.active.clear();
    this.previous = -1;
  }
  advance(position: number) {
    const rebuilt = this.previous < 0 || position < this.previous;
    const staleWindow = position - this.previous > 0.5;
    if (rebuilt) this.reset();
    const on: MusicalNoteEvent[] = [];
    const off: MusicalNoteEvent[] = [];
    for (const [id, n] of this.active)
      if (n.startTime + n.duration <= position) {
        off.push(n);
        this.active.delete(id);
      }
    while (this.cursor < this.notes.length && this.notes[this.cursor].startTime <= position) {
      const n = this.notes[this.cursor++];
      if (n.startTime + n.duration > position) {
        this.active.set(n.id, n);
        on.push(n);
      } else if (!rebuilt && !staleWindow) {
        on.push(n);
        off.push(n);
      }
    }
    this.previous = position;
    return { on, off, rebuilt };
  }
}
