/**
 * Built-in demo tracks, generated procedurally from the same three timbres. They are original
 * compositions made in code, so there is no third-party license to track. Replace or add real
 * openly licensed recordings in public/tracks/ and list them in ATTRIBUTION.md.
 */
import { TARGET_LOUDNESS_LUFS } from '../config/stimuli';
import type { Timbre } from '../types';
import { measureLoudness, normalizeLoudness } from './loudness';
import { renderTone } from './synth';

/** Tracks generated in code (rendered in a Web Worker). */
export type GeneratedTrackId = 'rain' | 'bloom' | 'voices';
export type FileTrackId = 'yinyun' | 'childhood' | 'growing-up' | 'wonderful' | 'aurora' | 'tea';
export type TrackId = GeneratedTrackId | FileTrackId;
export const DEFAULT_TRACK = 'yinyun' as const;
export const COLLECTIONS = ['Forest Waltz', 'Butterfly Dreams', 'Moonlight', 'Rain and Soul', 'Aurora', 'Ink and Strings', 'Experimental Audio'] as const;
export type Collection = typeof COLLECTIONS[number];
type BaseTrack = { title: string; artist: string; description: string; collection: Collection; duration: number; lang?: string };
export type Recording = BaseTrack & { id: FileTrackId; file: string; gain: number; source?: string };
export type TrackInfo = Recording | (BaseTrack & { id: GeneratedTrackId });
function buckley(id: Exclude<FileTrackId, 'yinyun' | 'tea'>, title: string, collection: Collection, description: string, duration: number, gain: number): Recording {
  return {id, title, collection, description, duration, gain, artist: 'Scott Buckley',
    file: 'tracks/' + id + '.mp3', source: 'https://www.scottbuckley.com.au/library/' + id + '/'};
}
const CHORDS = {
  C: [48, 52, 55], Am: [45, 48, 52], F: [41, 45, 48], G: [43, 47, 50], Em: [40, 43, 47], Dm: [38, 41, 45],
};

export const TRACKS: TrackInfo[] = [
  {id: DEFAULT_TRACK, title: '氤氲之森', artist: 'CMJ', collection: 'Forest Waltz', description: 'The forest opening piece', lang: 'zh', duration: 163.38, file: 'tracks/yinyun-zhisen-cmj.mp3', gain: .80661},
  buckley('childhood', 'Childhood', 'Butterfly Dreams', 'Tender piano and strings', 137.08, .80064),
  buckley('growing-up', 'Growing Up', 'Moonlight', 'A reflective piano solo in triplets', 115.2, .96902),
  buckley('wonderful', 'Wonderful', 'Rain and Soul', 'A buoyant groove for organ, vibes, bass and drums', 133.65, .61359),
  buckley('aurora', 'Aurora', 'Aurora', 'Warm synths and swelling orchestral strings', 498.77, .72468),
  {id:'tea', title:'All The Tea In China',artist:'Shane Ivers',collection:'Ink and Strings',description:'Guzheng, flute and erhu',duration:160.17,file:'tracks/all-the-tea-in-china.mp3',gain:.44575,source:'https://www.silvermansound.com/free-music/all-the-tea-in-china'},
  ...(['rain','bloom','voices'] as const).map((id, i) => ({
    id, title: ['Rain on the keys','Slow bloom','Four voices'][i], artist: 'Color Fingerprint',
    description: 'A synthesized sound–color study', collection: 'Experimental Audio' as const,
    duration: Math.max(...composition(id).map(n => n.t + n.dur)) + 1,
  })),
];
export const isRecording = (track: TrackInfo): track is Recording => 'file' in track;

type Note = { t: number; midi: number; dur: number; timbre: Timbre; vel: number; pan?: number };

function rainNotes(): Note[] {
  const notes: Note[] = [];
  const prog = [CHORDS.C, CHORDS.Am, CHORDS.F, CHORDS.G, CHORDS.C, CHORDS.Em, CHORDS.F, CHORDS.G];
  const step = 0.3125; // eighth notes at 96 bpm
  let t = 0.2;
  prog.forEach((chord, bar) => {
    const pattern = [0, 1, 2, 3, 4, 5, 4, 3]; // up through two octaves and back
    const tones = [...chord.map((m) => m + 12), ...chord.map((m) => m + 24)];
    pattern.forEach((p, i) => {
      notes.push({ t: t + i * step, midi: tones[p] + (bar % 2 === 1 && p > 3 ? 12 : 0), dur: 1.6, timbre: 'piano', vel: 0.55 + 0.1 * Math.sin(i) });
    });
    notes.push({ t, midi: chord[0], dur: 2.6, timbre: 'piano', vel: 0.6 });
    t += 8 * step;
  });
  return notes;
}

function bloomNotes(): Note[] {
  const notes: Note[] = [];
  const prog = [CHORDS.Dm, CHORDS.F, CHORDS.C, CHORDS.G, CHORDS.Am, CHORDS.F, CHORDS.C, CHORDS.G];
  const melody = [74, 77, 76, 72, 74, 79, 81, 79, 76, 77, 72, 71, 72, 76, 74, 74];
  let t = 0.2;
  prog.forEach((chord, bar) => {
    chord.forEach((m, i) => notes.push({ t: t + i * 0.05, midi: m + 12, dur: 3.9, timbre: 'strings', vel: 0.35 }));
    notes.push({ t: t + 1.0, midi: melody[bar * 2], dur: 1.4, timbre: 'sine', vel: 0.5 });
    notes.push({ t: t + 2.5, midi: melody[bar * 2 + 1], dur: 1.3, timbre: 'sine', vel: 0.45 });
    t += 4;
  });
  return notes;
}

function voicesNotes(): Note[] {
  const notes: Note[] = [];
  let t = 0.2;
  const phrases: { timbre: Timbre; line: number[]; step: number; dur: number }[] = [
    { timbre: 'piano', line: [60, 64, 67, 72, 76, 79], step: 0.32, dur: 1.4 },
    { timbre: 'strings', line: [67, 65, 64, 62, 60], step: 0.55, dur: 0.7 },
    { timbre: 'sine', line: [84, 88, 91, 88, 84], step: 0.4, dur: 0.5 },
    { timbre: 'piano', line: [48, 52, 55, 60, 55, 52], step: 0.32, dur: 1.4 },
    { timbre: 'strings', line: [55, 57, 59, 60, 62, 64], step: 0.5, dur: 0.65 },
    { timbre: 'sine', line: [72, 69, 65, 62, 60], step: 0.45, dur: 0.55 },
    { timbre: 'voice', line: [64, 67, 69, 67, 64], step: 0.6, dur: 0.75 },
  ];
  for (let round = 0; round < 2; round++) {
    for (const p of phrases) {
      p.line.forEach((m, i) => notes.push({ t: t + i * p.step, midi: m + (round ? 2 : 0), dur: p.dur, timbre: p.timbre, vel: 0.5 }));
      t += p.line.length * p.step + 0.6; // breath of silence between voices
    }
  }
  return notes;
}

/**
 * Where each instrument sits in the stereo field, −1 left … +1 right. Piano is spread by pitch like a
 * keyboard (low notes left, high right); strings sit right, the pure tone left, the voice centre.
 */
export function panFor(timbre: Timbre, midi: number): number {
  if (timbre === 'piano') return Math.max(-0.7, Math.min(0.7, (midi - 66) / 24));
  if (timbre === 'strings') return 0.55;
  if (timbre === 'sine') return -0.5;
  return 0;
}

export function composition(id: GeneratedTrackId): Note[] {
  return id === 'rain' ? rainNotes() : id === 'bloom' ? bloomNotes() : voicesNotes();
}

/** Stereo version of a demo track: each note placed with an equal-power pan law. Returns [left, right]. */
export function renderTrackStereo(id: GeneratedTrackId, sampleRate: number): [Float32Array, Float32Array] {
  return renderNotesStereo(composition(id), sampleRate);
}

export function renderNotesStereo(notes: Note[], sampleRate: number): [Float32Array, Float32Array] {
  const end = Math.max(...notes.map((n) => n.t + n.dur)) + 1;
  const len = Math.ceil(end * sampleRate);
  const left = new Float32Array(len);
  const right = new Float32Array(len);
  notes.forEach((n, i) => {
    const fade = n.timbre === 'strings' || n.timbre === 'voice' ? 200 : n.timbre === 'sine' ? 40 : 15;
    const tone = renderTone(n.timbre, n.midi, sampleRate, { durationMs: n.dur * 1000, fadeMs: fade, velocity: n.vel, seed: i + 1 });
    const theta = (((n.pan ?? panFor(n.timbre, n.midi)) + 1) * Math.PI) / 4;
    // ×√2 so a centred note is as loud in each ear as in the mono version.
    const gl = Math.cos(theta) * Math.SQRT2;
    const gr = Math.sin(theta) * Math.SQRT2;
    const offset = Math.round(n.t * sampleRate);
    for (let k = 0; k < tone.length && offset + k < len; k++) {
      left[offset + k] += tone[k] * gl;
      right[offset + k] += tone[k] * gr;
    }
  });
  // Normalize on the mid (mono) signal so the stereo track matches the mono loudness target.
  const mid = left.map((l, k) => (l + right[k]) / 2);
  let gain = 10 ** ((TARGET_LOUDNESS_LUFS - measureLoudness(mid, sampleRate)) / 20);
  let peak = 0;
  for (let k = 0; k < len; k++) peak = Math.max(peak, Math.abs(left[k]), Math.abs(right[k]));
  if (peak * gain > 0.89) gain = 0.89 / peak;
  for (let k = 0; k < len; k++) {
    left[k] *= gain;
    right[k] *= gain;
  }
  return [left, right];
}

export function renderTrack(id: GeneratedTrackId, sampleRate: number): Float32Array {
  const notes = composition(id);
  const end = Math.max(...notes.map((n) => n.t + n.dur)) + 1;
  const out = new Float32Array(Math.ceil(end * sampleRate));
  notes.forEach((n, i) => {
    const fade = n.timbre === 'strings' || n.timbre === 'voice' ? 200 : n.timbre === 'sine' ? 40 : 15;
    const tone = renderTone(n.timbre, n.midi, sampleRate, { durationMs: n.dur * 1000, fadeMs: fade, velocity: n.vel, seed: i + 1 });
    const offset = Math.round(n.t * sampleRate);
    for (let k = 0; k < tone.length && offset + k < out.length; k++) out[offset + k] += tone[k];
  });
  normalizeLoudness(out, sampleRate, TARGET_LOUDNESS_LUFS);
  return out;
}
