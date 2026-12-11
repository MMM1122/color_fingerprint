import { describe, expect, it } from 'vitest';
import { FlashLimiter, defaultLimiterOptions, maxFlashesPerSecond } from '../../src/visuals/safety';
import { ParticleField } from '../../src/visuals/particles';
import { FeatureExtractor } from '../../src/audio/features';
import { mulberry32 } from '../../src/science/trials';

const FPS = 60;

describe('flash counter (WCAG definition)', () => {
  it('counts a 10 Hz full-swing square wave as 10 flashes per second', () => {
    const s = Array.from({ length: FPS * 2 }, (_, i) => (Math.floor(i / 3) % 2 ? 0.6 : 0));
    expect(maxFlashesPerSecond(s, FPS)).toBeGreaterThanOrEqual(9);
  });
  it('ignores small changes', () => {
    const s = Array.from({ length: FPS * 2 }, (_, i) => (Math.floor(i / 3) % 2 ? 0.05 : 0));
    expect(maxFlashesPerSecond(s, FPS)).toBe(0);
  });
});

describe('flash limiter', () => {
  for (const reduced of [false, true]) {
    it(`keeps an adversarial 10 Hz on/off input at ≤ 3 flashes/s (reduced motion: ${reduced})`, () => {
      const lim = new FlashLimiter(defaultLimiterOptions(reduced));
      const out: number[] = [];
      for (let i = 0; i < FPS * 5; i++) out.push(lim.step(Math.floor(i / 3) % 2 ? 0.6 : 0, 1 / FPS, i / FPS));
      expect(maxFlashesPerSecond(out, FPS)).toBeLessThanOrEqual(3);
    });
  }

  it('enforces the 3-flash budget even with a fast slew rate', () => {
    const lim = new FlashLimiter({ maxSlewPerSec: 100, maxFlashesPerSec: 3, delta: 0.1, darkerBelow: 0.8 });
    const out: number[] = [];
    // Slow enough that each half-cycle reaches full height: 8 Hz square wave.
    for (let i = 0; i < FPS * 5; i++) out.push(lim.step(Math.floor((i * 16) / FPS) % 2 ? 0.5 : 0, 1 / FPS, i / FPS));
    expect(maxFlashesPerSecond(out, FPS)).toBeLessThanOrEqual(3);
  });
});

describe('safety test from spec section 8', () => {
  it('a synthetic track of loud clicks at 10/s produces ≤ 3 flashes per second', () => {
    const SR = 44100;
    const seconds = 6;
    const audio = new Float32Array(SR * seconds);
    for (let k = 0; k < seconds * 10; k++) {
      const start = Math.round((k / 10) * SR);
      for (let i = 0; i < 400; i++) audio[start + i] = 0.95 * (i % 2 ? 1 : -1) * Math.exp(-i / 80);
    }
    const cases = [[false, 'forest-bloom'], [true, 'forest-bloom'], [false, 'fireworks'], [false, 'ripples'],
      [false, 'constellation'], [false, 'glow'], [true, 'glow']] as const;
    const runs = cases.map(([reducedMotion, style]) => ({
      field: new ParticleField({ reducedMotion, intensity: 1, aspect: 16 / 9, style }, mulberry32(3)),
      shown: [] as number[],
    }));
    // The input audio is identical for every renderer. Extract each frame once.
    const fx = new FeatureExtractor(SR);
    const hop = SR / FPS;
    for (let f = 0; f * hop + 2048 < audio.length; f++) {
      const start = Math.round(f * hop);
      const feat = fx.analyze(audio.subarray(start, start + 2048), (f / FPS) * 1000);
      for (const {field, shown} of runs) {
        if (field.style === 'forest-bloom' && feat.onset) {
          field.woodlandMark('light', .3, .2, [.68,.24,28], .055, 2.6);
          field.woodlandMark('garden', .1, -.6, [.68,.24,28], .036, 18);
        }
        field.update(
          { color: [0.68, 0.24, 28], midi: 70, rms: feat.rms, onset: feat.onset, flatness: feat.flatness, silent: feat.silent },
          1 / FPS, f / FPS,
        );
        shown.push(field.shownLuminance);
      }
    }
    for (const {field, shown} of runs) expect(maxFlashesPerSecond(shown, FPS), field.style).toBeLessThanOrEqual(3);
  });
});

describe('fireworks', () => {
  it('bursts on onsets, capped per second, and sparks fall and fade', () => {
    const field = new ParticleField({ reducedMotion: false, intensity: 1, aspect: 16 / 9, style: 'fireworks' }, mulberry32(9));
    const counts: number[] = [];
    for (let f = 0; f < FPS * 2; f++) {
      field.update({ color: [0.7, 0.15, 250], midi: 70, rms: 0.3, onset: f % 3 === 0, flatness: 0.1, silent: false }, 1 / FPS, f / FPS);
      counts.push(field.sparks.active.reduce((a, b) => a + b, 0));
    }
    expect(Math.max(...counts)).toBeGreaterThan(50);
    // 20 onsets/s requested, at most 4 bursts/s × ≤ 70 sparks, × ~1.7 s life.
    expect(Math.max(...counts)).toBeLessThanOrEqual(4 * 70 * 2);
    for (let f = 0; f < FPS * 3; f++) field.update({ color: null, midi: null, rms: 0, onset: false, flatness: 0, silent: true }, 1 / FPS, 2 + f / FPS);
    expect(field.sparks.active.reduce((a, b) => a + b, 0)).toBe(0);
  });

  it('reduced motion always uses the soft glow (no bursts)', () => {
    const field = new ParticleField({ reducedMotion: true, intensity: 1, aspect: 16 / 9, style: 'fireworks' }, mulberry32(9));
    for (let f = 0; f < FPS; f++) field.update({ color: [0.7, 0.15, 250], midi: 70, rms: 0.3, onset: true, flatness: 0.1, silent: false }, 1 / FPS, f / FPS);
    expect(field.style).toBe('glow');
    expect(field.sparks.active.reduce((a, b) => a + b, 0)).toBe(0);
  });
});

describe('water drops and constellation', () => {
  const run = (style: 'ripples' | 'constellation', onsetsPerSec: number, seconds: number, midiAt = (_f: number) => 67) => {
    const field = new ParticleField({ reducedMotion: false, intensity: 1, aspect: 16 / 9, style }, mulberry32(4));
    let maxRings = 0;
    let maxStars = 0;
    const every = Math.round(FPS / onsetsPerSec);
    for (let f = 0; f < FPS * seconds; f++) {
      field.update({ color: [0.75, 0.14, 210], midi: midiAt(f), rms: 0.3, onset: f % every === 0, flatness: 0.1, silent: false, timbre: 'sine' }, 1 / FPS, f / FPS);
      maxRings = Math.max(maxRings, field.ripples.active.reduce((a, b) => a + b, 0));
      maxStars = Math.max(maxStars, field.constellation.activeCount());
    }
    return { field, maxRings, maxStars };
  };

  it('drops make rings, capped per second, and rings grow then fade', () => {
    const { field, maxRings } = run('ripples', 20, 3);
    expect(maxRings).toBeGreaterThan(4);
    expect(maxRings).toBeLessThanOrEqual(3 * 4 * 3); // ≤ 3 drops/s × ≤ 4 rings × ~3 s
    const radii = Array.from(field.ripples.r).filter((_, i) => field.ripples.active[i]);
    expect(Math.max(...radii)).toBeGreaterThan(0.3);
    for (let f = 0; f < FPS * 4; f++) field.update({ color: null, midi: null, rms: 0, onset: false, flatness: 0, silent: true }, 1 / FPS, 3 + f / FPS);
    expect(field.ripples.active.reduce((a, b) => a + b, 0)).toBe(0);
  });

  it('constellation: ≤ 4 stars per second, higher notes sit higher, stars move left to right, joined by lines', () => {
    // A rising scale: one note per onset.
    const { field, maxStars } = run('constellation', 3, 4, (f) => 50 + Math.floor(f / 20) * 2);
    expect(maxStars).toBeGreaterThanOrEqual(10);
    expect(maxStars).toBeLessThanOrEqual(4 * 4);
    const stars = field.constellation.stars.filter((s) => s.active).sort((a, b) => a.x - b.x);
    for (let i = 1; i < stars.length; i++) expect(stars[i].y).toBeGreaterThanOrEqual(stars[i - 1].y - 1e-9);
    expect(field.constellation.lineCount).toBeGreaterThanOrEqual(stars.length - 2);
    // Dust is drawn as well, and it is gray.
    expect(field.constellation.starCount).toBe(stars.length + 70);
  });

  it('constellation: a pause starts a new constellation (no line across the gap), and stars fade out', () => {
    const { field } = run('constellation', 3, 2);
    const quiet = { color: null, midi: null, rms: 0, onset: false, flatness: 0, silent: true } as const;
    for (let f = 0; f < FPS * 3; f++) field.update(quiet, 1 / FPS, 2 + f / FPS);
    field.update({ color: [0.75, 0.14, 210], midi: 67, rms: 0.3, onset: true, flatness: 0.1, silent: false }, 1 / FPS, 5.1);
    expect(field.constellation.last!.link).toBeNull();
    for (let f = 0; f < FPS * 13; f++) field.update(quiet, 1 / FPS, 5.2 + f / FPS);
    expect(field.constellation.activeCount()).toBe(0);
    expect(field.constellation.lineCount).toBe(0);
  });

  it('constellation: with stereo on, a star leans toward its side within its column', () => {
    const at = (pan: number) => {
      const field = new ParticleField({ reducedMotion: false, intensity: 1, aspect: 16 / 9, style: 'constellation' }, mulberry32(1));
      field.update({ color: [0.7, 0.14, 210], midi: 67, rms: 0.3, onset: true, flatness: 0.1, silent: false, space: { pan, width: 0 } }, 1 / FPS, 0);
      return field.constellation.last!.x;
    };
    expect(at(1)).toBeGreaterThan(at(-1));
    expect(at(1) - at(-1)).toBeLessThan(0.3); // within about one column
  });
});
