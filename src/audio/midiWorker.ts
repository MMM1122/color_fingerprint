/// <reference lib="webworker" />
import { Midi } from '@tonejs/midi';
import type { MusicalNoteEvent } from './noteEvents';
import type { Timbre } from '../types';
import { renderNotesStereo } from './tracks';

/** This local experimental instrument bank has four voices. All other programs are approximations. */
function voice(program: number): Timbre {
  if (program >= 52 && program <= 54) return 'voice';
  if (program >= 40 && program <= 51) return 'strings';
  if (program >= 72 && program <= 87) return 'sine';
  return 'piano';
}
self.onmessage = (e: MessageEvent<ArrayBuffer>) => {
  try {
    const data = new DataView(e.data);
    if (
      data.byteLength < 14 ||
      data.getUint32(0) !== 0x4d546864 ||
      data.getUint16(8) > 1 ||
      data.getUint16(12) & 0x8000
    )
      throw new Error('Choose a standard format 0 or 1 MIDI file with beat-based timing.');
    const midi = new Midi(e.data);
    const notes: MusicalNoteEvent[] = [];
    let totalSeconds = 0;
    for (const [trackId, track] of midi.tracks.entries()) {
      if (track.instrument.percussion) continue;
      const changes = track.controlChanges[10] ?? [];
      let cc = 0,
        pan = 0;
      for (const [i, n] of track.notes.entries()) {
        if (!(n.duration > 0) || n.velocity <= 0) continue;
        while (cc < changes.length && changes[cc].time <= n.time) pan = changes[cc++].value * 2 - 1;
        totalSeconds += n.duration;
        if (n.time + n.duration > 300 || totalSeconds > 1500 || notes.length >= 15000)
          throw new Error('Choose a shorter MIDI arrangement (up to five minutes and 15,000 notes).');
        notes.push({
          id: trackId + '-' + i,
          startTime: n.time,
          duration: n.duration,
          midi: n.midi,
          velocity: n.velocity,
          instrument: track.instrument.name,
          timbre: voice(track.instrument.number),
          pan,
        });
      }
    }
    if (!notes.length) throw new Error('This file has no pitched MIDI notes.');
    const rate = 24000;
    const [left, right] = renderNotesStereo(
      notes.map((n) => ({
        t: n.startTime,
        dur: n.duration,
        midi: n.midi,
        vel: n.velocity,
        timbre: n.timbre,
        pan: n.pan,
      })),
      rate,
    );
    self.postMessage({ notes, left, right, rate }, { transfer: [left.buffer, right.buffer] });
  } catch (e) {
    self.postMessage({ error: (e as Error).message });
  }
};
