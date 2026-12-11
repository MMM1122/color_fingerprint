import { describe, expect, it } from 'vitest';
import { renderNotesStereo } from '../../src/audio/tracks';
import { BufferClock } from '../../src/audio/transport';
import { NoteTimeline, noteInput, scoreFor, type MusicalNoteEvent } from '../../src/audio/noteEvents';
import { makePersonalMap } from '../../src/mapping/personalMap';
import { butterflyCount, flight } from '../../src/visuals/butterflies';
import { DeerMotion } from '../../src/visuals/deer';
import { ParticleField, type FieldInput } from '../../src/visuals/particles';
import { DEFAULT_TRACK, TRACKS, isRecording } from '../../src/audio/tracks';
import { oklchToRgb01 } from '../../src/science/color';
import type { Oklch } from '../../src/types';

const idle: FieldInput = { color: null, midi: null, rms: 0, onset: false, flatness: 0, silent: true };
const chord: MusicalNoteEvent[] = [60, 64, 67].map((m, i) => ({
  id: String(i),
  midi: m,
  startTime: 1,
  duration: 0.75,
  instrument: 'strings',
  timbre: 'strings',
  pan: (i - 1) * 0.8,
  velocity: 0.7,
}));
const colors: Oklch[] = [
  [0.5, 0.12, 35],
  [0.7, 0.09, 130],
  [0.6, 0.13, 270],
];
const map = makePersonalMap({ strings: { 57: colors[0], 65: colors[1], 74: colors[2] } });
const field = () =>
  new ParticleField({ reducedMotion: false, intensity: 1, aspect: 1.5, style: 'forest-bloom' }, () => 0.5);

describe('musical transport and color', () => {
  it('keeps offset through pause, resume, seeking and loops', () => {
    const clock = new BufferClock(10);
    clock.start(50, 0);
    clock.hold(clock.position(53, false));
    expect(clock.position(90, false)).toBe(3);
    clock.start(90, 3);
    expect(clock.position(99, true)).toBe(2);
    clock.hold(8);
    expect(clock.position(109, false)).toBe(8);
  });
  it('emits the independent chord once, releases it, and rebuilds active notes after a seek', () => {
    const t = new NoteTimeline(chord);
    expect(t.advance(0.9).on).toHaveLength(0);
    expect(t.advance(1).on).toEqual(chord);
    expect(t.advance(1.65).on).toHaveLength(0);
    expect(t.advance(1.75).off).toEqual(chord);
    expect(t.advance(1.23).on).toEqual(chord);
    t.reset();
    expect(t.advance(2.3).on).toHaveLength(0);
  });
  it('maps each simultaneous note with its calibrated pitch and stereo position', () => {
    const f = field();
    f.update(
      idle,
      1 / 60,
      1,
      chord.map((n) => noteInput(n, map, true)),
    );
    const marks = f.particles.filter((p) => p.active);
    expect(marks.map((p) => p.rgb)).toEqual(chord.map((n) => oklchToRgb01(map.colorFor('strings', n.midi))));
    expect(marks[0].x).toBeLessThan(-.5);
    expect(Math.abs(marks[1].x)).toBeLessThan(.001); // includes one frame of ribbon drift
    expect(marks[2].x).toBeGreaterThan(.5);
    expect(noteInput(chord[0], map, false).space).toBeNull();
    f.clearEffects();
    expect(f.particles.some((p) => p.active)).toBe(false);
  });
  it('keeps the lowest MIDI piano note finite and within the stereo peak ceiling', () => {
    const channels=renderNotesStereo([{t:0, dur:4, midi:0, timbre:'piano', vel:1}],8000);
    for(const ch of channels) expect(ch.every(v=>Number.isFinite(v) && Math.abs(v)<=.89001)).toBe(true);
  });
  it('uses the original demo score and the normalized recording catalog', () => {
    expect(TRACKS[0].id).toBe(DEFAULT_TRACK);
    expect(scoreFor('rain').filter((n) => n.startTime === 0.2).length).toBeGreaterThan(1);
    // Stereo peaks measured on the files using the same decoder as the loudness analysis.
    const peaks: Record<string, number> = {
      yinyun: 0.932451,
      childhood: 0.814008,
      'growing-up': 0.918449,
      wonderful: 0.952164,
      aurora: 0.886105,
      tea: 1,
    };
    for (const t of TRACKS.filter(isRecording)) {
      expect(t.gain * peaks[t.id]).toBeLessThanOrEqual(0.89001);
    }
  });
});

describe('living forest', () => {
  it('keeps curved flight in bounds across mobile, tablet and desktop densities', () => {
    expect([390, 850, 1400].map((w) => butterflyCount(w, 1, 1))).toEqual([6, 10, 16]);
    expect(butterflyCount(390, 1, 0.5)).toBe(3);
    for (let i = 0; i < 16; i++)
      for (let t = 0; t < 600; t += 2) {
        const p = flight(i, t, 0.28);
        expect(Math.abs(p.x)).toBeLessThan(1);
        expect(Math.abs(p.y)).toBeLessThan(1);
      }
    expect(flight(2, 1, 0)).not.toEqual(flight(2, 2, 0));
  });
  it('reserves leaps for rhythmic accents and settles to rest with reduced motion', () => {
    const m = new DeerMotion();
    const states = new Set<string>();
    const leapStarts: number[] = [];
    for (let i = 0; i < 1200; i++) {
      const prev = m.state;
      m.step(1 / 60, 0.8, i % 20 === 0, false);
      states.add(m.state);
      if (m.state === 'leaping' && prev !== 'leaping') leapStarts.push(i / 60);
      expect(Math.abs(m.x)).toBeLessThanOrEqual(0.62);
    }
    expect(states.has('leaping') && states.has('landing') && states.has('trotting')).toBe(true);
    expect(Math.round((leapStarts[1] - leapStarts[0]) * 60)).toBeGreaterThanOrEqual(480);
    const x = m.x;
    m.step(0.1, 1, true, true);
    expect([m.state, m.height, m.x]).toEqual(['resting', 0, x]);
  });
  it('bounds flower and ribbon pools, fades in silence and clears bursts for reduced motion', () => {
    const f = field();
    for (let i = 0; i < 900; i++) f.woodlandMark('garden', 0, 0, colors[0], 0.04, 2);
    expect(f.particles.filter((p) => p.active)).toHaveLength(320);
    for (let i = 0; i < 180; i++) f.update(idle, 1 / 60, i / 60);
    expect(f.particles.some((p) => p.active)).toBe(false);
    f.update(
      { ...idle, color: colors[0], midi: 70, rms: 0.18, onset: true, silent: false, timbre: 'piano' },
      1 / 60,
      4,
    );
    expect(f.sparks.active.some(Boolean)).toBe(true);
    f.setReducedMotion(true);
    expect(f.sparks.active.some(Boolean)).toBe(false);
    expect(f.style).toBe('glow');
  });
});
