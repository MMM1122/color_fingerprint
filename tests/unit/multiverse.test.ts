import { describe, it, expect } from 'vitest';
import type { WorldFrame, WorldNote } from '../../src/visuals/worlds/types';
import { worldDefaults } from '../../src/visuals/worlds/types';
import { Composition } from '../../src/visuals/worlds/shared/composition';
import { HeardNotes, HISTORY, mappedNote, scoreHistory } from '../../src/visuals/worlds/shared/events';
import { measureLight } from '../../src/visuals/worlds/shared/PaintedWorld';
import { ParticleField, type FieldInput } from '../../src/visuals/particles';
import { defaultLimiterOptions, FlashLimiter, maxFlashesPerSecond } from '../../src/visuals/safety';
import { JELLY_LIMIT } from '../../src/visuals/worlds/ocean/jellyfish';
import { FishSchool } from '../../src/visuals/worlds/ocean/fishSchool';
import { STAR_CAPACITY } from '../../src/visuals/worlds/cosmos/musicalStars';
import { connected } from '../../src/visuals/worlds/cosmos/melodyConstellations';
import { INK_CAPACITY } from '../../src/visuals/worlds/ink/inkDiffusion';
import { PLANT_CAPACITY, growth, stages } from '../../src/visuals/worlds/garden/seeds';
import { scoreFor } from '../../src/audio/noteEvents';
import { makeDefaultMap } from '../../src/mapping/personalMap';
const input: FieldInput = {
  silent: false,
  onset: true,
  color: [0.64, 0.15, 25],
  midi: 62,
  rms: 0.19,
  timbre: 'piano',
  flatness: 0,
};
const field = new ParticleField({ aspect: 1, reducedMotion: false, intensity: 1 });
function frame(changes: Partial<WorldFrame> = {}): WorldFrame {
  return {
    position: 0,
    playing: true,
    dt: 1 / 60,
    input,
    field,
    notes: [],
    held: [],
    history: () => [],
    generation: 1,
    revision: 0,
    native: true,
    settings: worldDefaults,
    reduced: false,
    intensity: 1,
    aspect: 1.5,
    width: 1024,
    budget: 1,
    ...changes,
  };
}
const events: WorldNote[] = Array.from({ length: 600 }, (_, i) => ({
  id: 'score-' + i,
  time: Math.floor(i / 3) * 0.3,
  midi: 40 + (i % 40),
  velocity: (i % 7) / 7,
  duration: 0.9,
  color: [0.64, 0.15, (i * 9) % 360],
  timbre: 'strings',
  instrument: 'viola',
}));
describe('shared world input and bounded artwork', () => {
  it('keeps MIDI chords and personal colors while seeking through the score', () => {
    const score = scoreFor('rain').sort((a, b) => a.startTime - b.startTime),
      map = makeDefaultMap();
    const notes = scoreHistory(score, 0.2, map, true);
    expect(notes).toHaveLength(2);
    expect(notes[0].id).not.toBe(notes[1].id);
    for (const n of notes) expect(n.color).toEqual(map.colorFor(n.timbre, n.midi));
    expect(mappedNote(score[0], map, false).pan).toBeUndefined();
    expect(scoreHistory(score, 0, map, true)).toEqual([]);
  });
  it('assigns one recorded mark per audible pitched onset and caps history', () => {
    const heard = new HeardNotes();
    for (const n of events) heard.detect(input, n.time, 3);
    expect(heard.history).toHaveLength(HISTORY);
    expect(new Set(heard.history.map((n) => n.id)).size).toBe(HISTORY);
    for (const change of [{ silent: true }, { onset: false }, { midi: null }])
      expect(heard.detect({ ...input, ...change }, 3, 3)).toEqual([]);
    heard.clear();
    expect(heard.history).toEqual([]);
  });
  for (const cap of [JELLY_LIMIT, STAR_CAPACITY, INK_CAPACITY, PLANT_CAPACITY]) {
    it('keeps the last bounded composition reproducible for capacity ' + cap, () => {
      const piece = new Composition(cap, cap === PLANT_CAPACITY);
      piece.advance(frame());
      for (const n of events) piece.advance(frame({ position: n.time, notes: [n] }));
      expect(piece.marks).toHaveLength(cap);
      expect(piece.fading.length).toBeLessThanOrEqual(8);
      const signature = () => piece.marks.map((n) => [n.id, n.x, n.y, n.color, n.born]);
      const expected = signature();
      piece.advance(
        frame({ position: events.at(-1)!.time, revision: 1, history: () => events.slice(-HISTORY) }),
      );
      expect(signature()).toEqual(expected);
      piece.advance(frame({ generation: 2 }));
      expect(piece.marks).toEqual([]);
    });
  }
  it('plants progress through the growth stages on the transport and can survive a track change', () => {
    const piece = new Composition(PLANT_CAPACITY, true);
    piece.advance(frame({ history: () => events.slice(0, 3) }));
    const seed = piece.marks[0];
    const observed = new Set<string>();
    for (let t = 0; t < 190; t += 0.05) observed.add(growth(seed, t, false, false).stage);
    expect([...observed]).toEqual(stages);
    expect(growth(seed, 20, true, false).stage).toBe('mature');
    piece.advance(frame({ playing: false, position: 4 }));
    const paused = growth(seed, piece.clock, true, false);
    piece.advance(frame({ playing: false, position: 4, dt: 0.1 }));
    expect(growth(seed, piece.clock, true, false)).toEqual(paused);
    expect(growth(seed, 4, true, true).stem).toBeLessThanOrEqual(paused.stem);
    piece.advance(frame({ generation: 2, history: () => events.slice(3, 4) }), true);
    expect(piece.marks).toHaveLength(4);
    piece.clear();
    expect(piece.marks).toEqual([]);
    expect(piece.fading).toEqual([]);
  });
  it('connects chords and starts a new constellation after a rest', () => {
    const piece = new Composition(3);
    piece.advance(frame({ history: () => events.slice(0, 3) }));
    const [a, b] = piece.marks;
    expect(connected(a, b)).toBe(true);
    expect(connected(a, { ...b, time: b.time + 4 })).toBe(false);
  });
  it('keeps the instanced school finite, bounded and cheaper at low quality', () => {
    const school = new FishSchool(),
      quiet = frame({ reduced: true, budget: 0.45 });
    for (let i = 0; i < 1200; i++) school.step(quiet, i / 60, 1, 1);
    expect(school.mesh.count).toBeLessThan(40);
    for (const fish of school.states) {
      expect(fish.x).toBeGreaterThanOrEqual(0);
      expect(fish.y).toBeLessThanOrEqual(1);
      expect(Number.isFinite(fish.vx + fish.vy)).toBe(true);
    }
    school.step(frame(), 25, 0, 0);
    expect(school.mesh.count).toBe(64);
    school.dispose();
  });
  it('schools with a bounded spatial-grid neighborhood and stays spread out', () => {
    const school = new FishSchool();
    const accent = { id: 'a', time: 3, midi: 72, velocity: 0.9, duration: 0.3, pan: 0.6, timbre: 'piano' as const, instrument: 'piano', color: [0.7, 0.1, 30] as [number, number, number] };
    for (let i = 0; i < 3600; i++)
      school.step(frame({ dt: 1 / 60, notes: i % 240 === 0 ? [accent] : [] }), i / 60, 0.6, 0.2);
    // Each fish inspects a small, capped set of neighbours, never the whole school.
    expect(school.neighbors).toBeLessThan(24);
    let close = 0;
    for (let i = 0; i < 64; i++)
      for (let j = i + 1; j < 64; j++) {
        const a = school.states[i],
          b = school.states[j];
        if (Math.hypot(a.x - b.x, a.y - b.y) < 0.004) close++;
      }
    // Separation keeps the school from collapsing onto one point.
    expect(close).toBeLessThan(40);
    const headings = school.states.map((s) => Math.sign(s.vx));
    expect(Math.abs(headings.reduce((a, b) => a + b, 0))).toBeGreaterThan(20);
    school.dispose();
  });
  it('meters the full artwork and carries red and luminance through shared exposure', () => {
    const pixels = new Uint8ClampedArray([255, 0, 0, 255, 255, 255, 255, 255]);
    const light = measureLight(pixels);
    expect(light.luminance).toBeCloseTo(0.6063, 2);
    expect(light.red).toBeCloseTo(0.5, 2);
    const f = new ParticleField({ aspect: 1, reducedMotion: true, intensity: 1 });
    Object.assign(f.worldLight, light);
    const series: number[] = [];
    for (let i = 0; i < 360; i++) {
      f.update({ ...input, silent: true }, 1 / 60, i / 60, []);
      series.push(f.shownLuminance);
    }
    expect(series[0]).toBeLessThan(0.03);
    expect(series.at(-1)).toBeLessThan(0.605);
    expect(maxFlashesPerSecond(series, 60)).toBe(0);
    const lim = new FlashLimiter(defaultLimiterOptions(false));
    lim.step(0.4, 1, 0);
    lim.setOptions(defaultLimiterOptions(true));
    expect(lim.current).toBe(0.4);
  });
});

describe('artwork capture and local gallery', () => {
  it('keeps only the newest pieces within the gallery limit', async () => {
    const { overflow, GALLERY_LIMIT } = await import('../../src/storage/artGallery');
    const items = Array.from({ length: GALLERY_LIMIT + 3 }, (_, i) => ({ id: 'a' + i, created: i }));
    expect(overflow(items)).toEqual(['a2', 'a1', 'a0']);
    expect(overflow(items.slice(0, 5))).toEqual([]);
  });
  it('summarises the personal palette without changing its colors', async () => {
    const { paletteSwatches } = await import('../../src/visuals/artwork');
    const { makeDefaultMap } = await import('../../src/mapping/personalMap');
    const { oklchToHex } = await import('../../src/science/color');
    const map = makeDefaultMap();
    const swatches = paletteSwatches(map);
    expect(swatches).toHaveLength(12);
    expect(swatches[1]).toBe(oklchToHex(map.colorFor('piano', 65)));
  });
});
