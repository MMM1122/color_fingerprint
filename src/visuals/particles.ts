/**
 * CPU particle simulation. Pure (no WebGL), so its luminance behaviour, and therefore the flash
 * limiter, can be tested headlessly.
 *
 * Two styles:
 *  - 'fireworks' (default): each note onset bursts into sharp sparks at the note's height. Sparks fly
 *    outward, slow down, fall under gravity and fade, leaving short streaks. A few faint glows sit
 *    behind them.
 *  - 'glow': the soft, drifting "mind's eye" field. Always used with reduced motion (spec: blur
 *    instead of bursts).
 *
 * Sound → visual mapping (spec section 4):
 *  - pitch + timbre → color (from the personal map)   - pitch height → vertical position, drift
 *  - loudness → size, spark count, glow (capped)       - onsets → new shapes (rate-capped)
 *  - noisiness → grain                                 - silence → shapes fade, background holds
 *
 * Safety: every shape's light passes through the flash limiter (exposure). Bursts are capped per
 * second, each burst covers only a small part of the screen, and sparks fade out over ≥ 0.9 s.
 */
import { MAP_MIDI_MAX, MAP_MIDI_MIN, SAFETY } from '../config/stimuli';
import type { Oklch } from '../types';
import { hueDelta, oklchToRgb01, relativeLuminance } from '../science/color';
import { FlashLimiter, defaultLimiterOptions } from './safety';
import { RIPPLES, Ripples } from './shapes';
import { CONSTELLATION, Constellation, starAlpha } from './constellation';
import type { Timbre } from '../types';

export type VisualStyle = 'forest-bloom' | 'fireworks' | 'ripples' | 'constellation' | 'glow';
export const VISUAL_STYLES: { id: VisualStyle; label: string }[] = [
  { id: 'forest-bloom', label: 'Forest Bloom' },
  { id: 'fireworks', label: 'Fireworks' },
  { id: 'ripples', label: 'Water drops' },
  { id: 'constellation', label: 'Constellation' },
  { id: 'glow', label: 'Soft glow' },
];

export type Particle = {
  active: boolean;
  x: number; y: number; vx: number; vy: number;
  size: number;
  rgb: [number, number, number]; // sRGB 0-1
  lum: number; // relative luminance of rgb
  red: number; // 0-1, how saturated-red the color is
  age: number; life: number; fadeIn: number;
  peak: number; grain: number;
  alpha: number;
  shape?: 'ribbon' | 'petals' | 'garden' | 'light' | 'hoof';
};

export type FieldInput = {
  color: Oklch | null;
  midi: number | null;
  rms: number;
  onset: boolean;
  flatness: number;
  silent: boolean;
  /** Closest timbre right now. */
  timbre?: Timbre;
  duration?: number;
  confidence?: number;
  timestamp?: number;
  /** Stereo position of the sound, when the source is stereo. null = mono, use the whole width. */
  space?: { pan: number; width: number } | null;
};

/**
 * Horizontal spawn position. Mono: anywhere across the screen (as before). Stereo: around the
 * sound's pan position, spread wider when the sound is wide. u1, u2 are uniform random numbers.
 */
export function spatialX(space: { pan: number; width: number } | null | undefined, range: number, u1: number, u2: number): number {
  if (!space) return (u1 * 2 - 1) * range;
  const spread = 0.15 + 0.85 * Math.min(1, space.width * 1.5);
  const x = space.pan * range * 0.9 + (u1 + u2 - 1) * spread * range;
  return Math.min(range, Math.max(-range, x));
}

export type FieldOptions = { reducedMotion: boolean; intensity: number; aspect: number; style?: VisualStyle; budget?: number };

const CAPACITY = 320;
export const SPARK_CAPACITY = 1600;
/** Visual bloom roughly adds this fraction of light on top of the shapes. */
export const BLOOM_GAIN = 0.6;

export const FIREWORKS = {
  maxBurstsPerSec: 4,
  /** When sound is sustained with no onsets, still burst this often (seconds). */
  idleBurstEvery: 0.7,
  minSparks: 36,
  maxSparks: 90,
  speed: [0.55, 1.25] as [number, number],
  drag: 1.5, // per second
  gravity: 0.3, // units per second²
  life: [1.0, 1.9] as [number, number],
  size: [0.016, 0.028] as [number, number],
  /** Hot white core at the start of each spark's life (seconds). */
  hotFor: 0.12,
  fadeIn: 0.05,
};

function redness([, c, h]: Oklch): number {
  const near = 1 - Math.min(1, Math.abs(hueDelta(h, 25)) / 35);
  return Math.max(0, near) * Math.min(1, Math.max(0, (c - 0.08) / 0.12));
}

/** Spark pool as flat arrays (fast to update and to upload to the GPU). */
export class Sparks {
  readonly n = SPARK_CAPACITY;
  readonly x = new Float32Array(this.n);
  readonly y = new Float32Array(this.n);
  readonly vx = new Float32Array(this.n);
  readonly vy = new Float32Array(this.n);
  readonly size = new Float32Array(this.n);
  readonly age = new Float32Array(this.n);
  readonly life = new Float32Array(this.n);
  /** Base color (sRGB 0-1) and the color shown this frame. */
  readonly base = new Float32Array(this.n * 3);
  readonly rgb = new Float32Array(this.n * 3);
  readonly alpha = new Float32Array(this.n);
  readonly lum = new Float32Array(this.n);
  readonly red = new Float32Array(this.n);
  readonly active = new Uint8Array(this.n);
  private cursor = 0;

  /** Next free slot (or the oldest one if full). */
  take(): number {
    for (let k = 0; k < this.n; k++) {
      const i = (this.cursor + k) % this.n;
      if (!this.active[i]) {
        this.cursor = (i + 1) % this.n;
        return i;
      }
    }
    const i = this.cursor;
    this.cursor = (i + 1) % this.n;
    return i;
  }
}

export class ParticleField {
  readonly worldLight={luminance:0,red:0};
  readonly particles: Particle[] = Array.from({ length: CAPACITY }, () => ({
    active: false, x: 0, y: 0, vx: 0, vy: 0, size: 0, rgb: [0, 0, 0], lum: 0, red: 0,
    age: 0, life: 1, fadeIn: 0.3, peak: 0, grain: 0, alpha: 0,
  }));
  readonly sparks = new Sparks();
  readonly ripples = new Ripples();
  readonly constellation: Constellation;
  private lumLimiter: FlashLimiter;
  private redLimiter: FlashLimiter;
  private spawnCredit = 0;
  private recentSpawns: number[] = [];
  private recentBursts: number[] = [];
  private lastBurst = -Infinity;
  private loud = 0;
  /** Global gain applied to every shape this frame (≤ 1), set by the limiters. */
  exposure = 1;
  /** Luminance the viewer sees (after limiting). */
  shownLuminance = 0;
  rawLuminance = 0;
  background: [number, number, number] = [0.02, 0.02, 0.02];
  private bgLab: Oklch = [0.1, 0, 0];

  constructor(public opts: FieldOptions, private rng: () => number = Math.random) {
    this.constellation = new Constellation(rng);
    this.lumLimiter = new FlashLimiter(defaultLimiterOptions(opts.reducedMotion));
    this.redLimiter = new FlashLimiter(defaultLimiterOptions(opts.reducedMotion));
  }

  /** Bursty styles only without reduced motion; reduced motion always gets the soft glow. */
  get style(): VisualStyle {
    return this.opts.reducedMotion ? 'glow' : (this.opts.style ?? 'fireworks');
  }

  setReducedMotion(r: boolean) {
    if (r === this.opts.reducedMotion) return;
    this.opts.reducedMotion = r;
    if (r) {
      this.sparks.active.fill(0); this.ripples.active.fill(0);
      for (const star of this.constellation.stars) star.active = false;
      for (const p of this.particles) if (p.shape) p.active = false;
    }
    this.lumLimiter.setOptions(defaultLimiterOptions(r));
    this.redLimiter.setOptions(defaultLimiterOptions(r));
  }

  private heightFor(midi: number) {
    return Math.min(1, Math.max(0, (midi - MAP_MIDI_MIN) / (MAP_MIDI_MAX - MAP_MIDI_MIN)));
  }

  private space: FieldInput['space'] = null;

  private x(range: number): number {
    return spatialX(this.space, range, this.rng(), this.rng());
  }

  /** Reuse the glow pool so woodland highlights share the luminance and saturated-red budget. */
  woodlandMark(kind: NonNullable<Particle['shape']>, x: number, y: number, color: Oklch, size: number, life: number) {
    const p = this.particles.find(q => !q.active);
    if (!p) return;
    const rgb = oklchToRgb01(color);
    Object.assign(p, { active: true, shape: kind, x, y, vx: kind === 'ribbon' ? .025 : 0,
      vy: kind === 'petals' ? .026 : 0, size, rgb, lum: relativeLuminance(rgb), red: redness(color),
      age: 0, life, fadeIn: kind === 'garden' ? .75 : .36, peak: this.opts.intensity * (kind === 'light' ? .46 : .82),
      grain: 0, alpha: 0 });
  }

  private bloom(input: FieldInput, now: number) {
    if (!input.color || input.midi == null) return;
    const loud = Math.min(1, input.rms / .25);
    if (input.timbre === 'sine') this.drop(input.color, input.midi, loud, now);
    else if (!input.timbre || input.timbre === 'piano') this.burst(input.color, input.midi, loud, now);
    else {
      const ribbon = input.timbre === 'strings';
      this.woodlandMark(ribbon ? 'ribbon' : 'petals', this.x(this.opts.aspect * .78), -.72 + 1.44 * this.heightFor(input.midi),
        input.color, (ribbon ? .22 : .084) * (.7 + loud * .6), Math.min(8, 2 + (input.duration ?? 1.2)));
      this.lastBurst = now;
      this.recentBursts.push(now);
    }
  }

  private spawnGlow(color: Oklch, midi: number, loud: number, grain: number, faint: boolean) {
    const p = this.particles.find((q) => !q.active);
    if (!p) return;
    const r = this.opts.reducedMotion;
    const t = this.heightFor(midi);
    const a = this.opts.aspect;
    p.active = true;
    p.shape = undefined;
    p.x = this.x(a * 0.85);
    p.y = -0.8 + t * 1.6 + (this.rng() - 0.5) * 0.15;
    const speed = (r ? 0.012 : 0.035) * (0.6 + this.rng() * 0.8);
    p.vy = (t - 0.45) * 2 * speed; // high notes drift up, low notes drift down
    p.vx = (this.rng() - 0.5) * speed;
    p.size = Math.min(0.5, (0.16 + loud * 0.3) * (0.8 + this.rng() * 0.4)) * (0.6 + 0.4 * this.opts.intensity) * (faint ? 1.6 : 1);
    p.rgb = oklchToRgb01(color);
    p.lum = relativeLuminance(p.rgb);
    p.red = redness(color);
    p.age = 0;
    p.life = (r ? 6 : 4) + this.rng() * 3;
    p.fadeIn = r ? 0.9 : 0.35;
    p.peak = 0.55 * (0.5 + 0.5 * this.opts.intensity) * (faint ? 0.1 : 1);
    p.grain = Math.min(1, grain * 4);
    p.alpha = 0;
  }

  /** One firework: sharp sparks flying out from a point at the note's height. */
  private burst(color: Oklch, midi: number, loud: number, now: number) {
    const F = FIREWORKS;
    const sp = this.sparks;
    const t = this.heightFor(midi);
    const a = this.opts.aspect;
    const cx = this.x(a * 0.75);
    const cy = -0.7 + t * 1.4;
    const fine = this.style === 'forest-bloom';
    const count = Math.round((fine ? .55 : 1) * (this.opts.budget ?? 1) * (F.minSparks + (F.maxSparks - F.minSparks) * loud) * (0.5 + 0.5 * this.opts.intensity));
    const speedScale = (fine ? 0.53 : 1) * (0.7 + 0.6 * loud);
    for (let k = 0; k < count; k++) {
      const i = sp.take();
      const ang = (k / count) * Math.PI * 2 + this.rng() * 0.3;
      const v = (F.speed[0] + (F.speed[1] - F.speed[0]) * this.rng()) * speedScale;
      sp.x[i] = cx;
      sp.y[i] = cy;
      sp.vx[i] = Math.cos(ang) * v;
      sp.vy[i] = Math.sin(ang) * v;
      sp.size[i] = (fine ? .48 : 1) * (F.size[0] + (F.size[1] - F.size[0]) * this.rng());
      sp.age[i] = 0;
      sp.life[i] = F.life[0] + (F.life[1] - F.life[0]) * this.rng();
      // Small per-spark variation so a burst shimmers instead of looking flat.
      const c: Oklch = fine ? color : [
        Math.min(0.97, Math.max(0.2, color[0] + (this.rng() - 0.5) * 0.12)),
        color[1] * (0.85 + this.rng() * 0.3),
        color[2] + (this.rng() - 0.5) * 8,
      ];
      const rgb = oklchToRgb01(c);
      sp.base.set(rgb, i * 3);
      sp.red[i] = redness(c);
      sp.active[i] = 1;
    }
    this.recentBursts.push(now);
    this.lastBurst = now;
  }

  /** One water drop: a few rings that start one after another and spread out. */
  private drop(color: Oklch, midi: number, loud: number, now: number) {
    const R = RIPPLES;
    const rp = this.ripples;
    const t = this.heightFor(midi);
    const a = this.opts.aspect;
    const cx = this.x(a * 0.8);
    const cy = -0.75 + t * 1.5;
    const rings = Math.round(R.ringsPerDrop[0] + (R.ringsPerDrop[1] - R.ringsPerDrop[0]) * loud);
    const rgb = oklchToRgb01(color);
    const lumC = relativeLuminance(rgb);
    const redC = redness(color);
    // Higher notes: faster, thinner rings (like small, quick drops).
    const speed = R.speed[0] + (R.speed[1] - R.speed[0]) * (0.4 * this.rng() + 0.6 * t);
    for (let k = 0; k < rings; k++) {
      const i = rp.take();
      rp.x[i] = cx;
      rp.y[i] = cy;
      rp.r[i] = 0;
      rp.speed[i] = speed * (this.style === 'forest-bloom' ? .46 : 1) * (1 - k * 0.08);
      rp.thick[i] = (R.thickness[1] - (R.thickness[1] - R.thickness[0]) * t) * (0.8 + 0.4 * loud);
      rp.age[i] = -k * R.ringGap;
      rp.life[i] = R.life[0] + (R.life[1] - R.life[0]) * this.rng();
      rp.rgb.set(rgb, i * 3);
      rp.lum[i] = lumC;
      rp.red[i] = redC;
      rp.alpha[i] = 0;
      rp.active[i] = 1;
    }
    this.recentBursts.push(now);
    this.lastBurst = now;
  }

  /** One star at the note's height, joined to the previous star by a thin line. */
  private star(color: Oklch, midi: number, loud: number, now: number) {
    const D = CONSTELLATION;
    const cs = this.constellation;
    const a = this.opts.aspect;
    const { col, continues } = cs.nextColumn(now);
    const step = (2 * a * 0.9) / D.columns;
    let x = -a * 0.9 + (col + 0.5) * step + (this.rng() - 0.5) * step * 0.3;
    if (this.space) x += this.space.pan * step * D.panLean;
    const y = -0.78 + this.heightFor(midi) * 1.56;
    const prev = cs.last;
    const s = cs.take();
    s.link =
      continues && prev && prev.active && prev !== s
        ? { x: prev.x, y: prev.y, rgb: prev.rgb, ageOffset: prev.age, life: prev.life, lum: prev.lum, red: prev.red }
        : null;
    s.active = true;
    s.x = x;
    s.y = y;
    s.size = (D.size[0] + (D.size[1] - D.size[0]) * loud) * (0.75 + 0.25 * this.opts.intensity);
    s.rgb = oklchToRgb01(color);
    s.lum = relativeLuminance(s.rgb);
    s.red = redness(color);
    s.age = 0;
    s.life = D.life[0] + (D.life[1] - D.life[0]) * this.rng();
    s.alpha = 0;
    cs.last = s;
    cs.lastAt = now;
    this.recentBursts.push(now);
    this.lastBurst = now;
  }

  clearEffects() {
    for (const p of this.particles) p.active = false;
    for (const star of this.constellation.stars) star.active = false;
    this.constellation.last = null;
    this.sparks.active.fill(0); this.ripples.active.fill(0);
    this.spawnCredit = 0; this.loud = 0;
    // Keep the rolling burst and flash budgets across seeks and track changes.
  }

  private scoreNote(note: FieldInput, now: number) {
    if (!note.color || note.midi == null) return;
    this.space = note.space;
    const loud = Math.min(1, note.rms / .25);
    if (this.style === 'glow') {
      const cap = this.opts.reducedMotion ? 3 : 8;
      if (this.recentSpawns.length >= cap) return;
      this.spawnGlow(note.color, note.midi, loud, 0, false); this.recentSpawns.push(now);
    } else if (this.recentBursts.length < (this.style === 'ripples' || this.style === 'forest-bloom' && note.timbre === 'sine' ? 3 : 4)) {
      if (this.style === 'forest-bloom') this.bloom(note, now);
      else if (this.style === 'ripples') this.drop(note.color, note.midi, loud, now);
      else if (this.style === 'fireworks') this.burst(note.color, note.midi, loud, now);
      else this.star(note.color, note.midi, loud, now);
    }
  }

  update(input: FieldInput, dt: number, now: number, score?: readonly FieldInput[]): void {
    const r = this.opts.reducedMotion;
    const style = this.style;
    this.space = input.space ?? null;
    const loudTarget = input.silent ? 0 : Math.min(1, input.rms / 0.25);
    this.loud += (loudTarget - this.loud) * (1 - Math.exp(-dt / 0.25));

    // ---- Spawning ----
    const maxPerSec = r ? 3 : style === 'fireworks' ? 2 : 8;
    this.recentSpawns = this.recentSpawns.filter((t) => now - t < 1);
    this.recentBursts = this.recentBursts.filter((t) => now - t < 1);
    if (score) for (const note of score) this.scoreNote(note, now);
    if (!score && input.color && input.midi != null && !input.silent) {
      if (style === 'forest-bloom') {
        if ((input.onset || now - this.lastBurst > (input.timbre === 'strings' ? .52 : 1.2)) && this.recentBursts.length < (input.timbre === 'sine' ? 3 : 4)) this.bloom(input, now);
      } else if (style === 'fireworks') {
        const wantBurst = input.onset || (now - this.lastBurst > FIREWORKS.idleBurstEvery && this.loud > 0.08);
        if (wantBurst && this.recentBursts.length < FIREWORKS.maxBurstsPerSec) {
          this.burst(input.color, input.midi, this.loud, now);
        }
        this.spawnCredit += dt * 0.6; // faint background glows
      } else if (style === 'ripples') {
        const want = input.onset || (now - this.lastBurst > RIPPLES.idleDropEvery && this.loud > 0.08);
        if (want && this.recentBursts.length < RIPPLES.maxDropsPerSec) this.drop(input.color, input.midi, this.loud, now);
        this.spawnCredit += dt * 0.4;
      } else if (style === 'constellation') {
        const want = input.onset || (now - this.lastBurst > CONSTELLATION.idleEvery && this.loud > 0.08);
        if (want && this.recentBursts.length < CONSTELLATION.maxPerSec) this.star(input.color, input.midi, this.loud, now);
        this.spawnCredit += dt * 0.3;
      } else {
        this.spawnCredit += dt * (r ? 1.2 : 2 + 4 * this.loud);
        if (input.onset && !r) this.spawnCredit += 1.5;
      }
      while (this.spawnCredit >= 1 && this.recentSpawns.length < maxPerSec) {
        this.spawnGlow(input.color, input.midi, this.loud, input.flatness, style !== 'glow');
        this.recentSpawns.push(now);
        this.spawnCredit -= 1;
      }
      this.spawnCredit = Math.min(this.spawnCredit, 3);
      // Background: a very dark, low-chroma echo of the current color, changing over seconds.
      const k = 1 - Math.exp(-dt / 2.5);
      const target: Oklch = [0.1 + 0.04 * input.color[0], Math.min(0.02, input.color[1] * 0.2), input.color[2]];
      if (style !== 'glow') {
        target[0] = 0.055 + 0.02 * input.color[0]; // night sky / dark water
        target[1] = Math.min(0.01, target[1]);
      }
      this.bgLab = [
        this.bgLab[0] + (target[0] - this.bgLab[0]) * k,
        this.bgLab[1] + (target[1] - this.bgLab[1]) * k,
        this.bgLab[2] + hueDelta(this.bgLab[2], target[2]) * k,
      ];
    }
    this.background = oklchToRgb01(this.bgLab);

    // ---- Glows: age and fade. Fade-out spans the last 40% of life (≥ 1.6 s). ----
    const area = 4 * this.opts.aspect;
    const bgLum = relativeLuminance(this.background);
    let lum = bgLum + this.worldLight.luminance;
    let red = this.worldLight.red;
    for (const p of this.particles) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.alpha = 0;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const fin = Math.min(1, p.age / p.fadeIn);
      const fout = Math.min(1, (p.life - p.age) / (p.life * 0.4));
      p.alpha = p.peak * fin * fout;
      // A Gaussian blob of "size" diameter covers about π(size/2)² × 0.5 of full intensity.
      const cover = p.shape ? 4 * p.size ** 2 / area : (Math.PI * (p.size / 2) ** 2 * 0.5) / area;
      lum += p.alpha * p.lum * cover * (1 + BLOOM_GAIN);
      red += p.alpha * p.red * cover * (1 + BLOOM_GAIN);
    }

    // ---- Sparks: drag, gravity, hot white core, fade ----
    const sp = this.sparks;
    const F = FIREWORKS;
    const drag = Math.exp(-F.drag * dt);
    for (let i = 0; i < sp.n; i++) {
      if (!sp.active[i]) continue;
      sp.age[i] += dt;
      const age = sp.age[i];
      const life = sp.life[i];
      if (age >= life) {
        sp.active[i] = 0;
        sp.alpha[i] = 0;
        continue;
      }
      sp.vx[i] *= drag;
      sp.vy[i] = sp.vy[i] * drag - F.gravity * dt;
      sp.x[i] += sp.vx[i] * dt;
      sp.y[i] += sp.vy[i] * dt;
      const hot = Math.max(0, 1 - age / F.hotFor) * 0.45;
      for (let c = 0; c < 3; c++) sp.rgb[i * 3 + c] = sp.base[i * 3 + c] + (1 - sp.base[i * 3 + c]) * hot;
      const fin = Math.min(1, age / F.fadeIn);
      const fout = (1 - age / life) ** 1.4;
      sp.alpha[i] = 1.0 * fin * fout * (0.65 + 0.35 * this.opts.intensity);
      const rr = sp.rgb[i * 3];
      const gg = sp.rgb[i * 3 + 1];
      const bb = sp.rgb[i * 3 + 2];
      sp.lum[i] = relativeLuminance([rr, gg, bb]);
      // Streak: width ≈ 2·size, length grows with speed.
      const speed = Math.hypot(sp.vx[i], sp.vy[i]);
      const cover = (2 * sp.size[i] * (2 * sp.size[i] + speed * STREAK_SECONDS) * 0.6) / area;
      lum += sp.alpha[i] * sp.lum[i] * cover * (1 + BLOOM_GAIN * 1.5);
      red += sp.alpha[i] * sp.red[i] * cover * (1 + BLOOM_GAIN * 1.5);
    }

    // ---- Ripples: rings spread at constant speed and thin out as they grow ----
    const rp = this.ripples;
    for (let i = 0; i < rp.n; i++) {
      if (!rp.active[i]) continue;
      rp.age[i] += dt;
      const age = rp.age[i];
      if (age < 0) {
        rp.alpha[i] = 0;
        continue;
      }
      if (age >= rp.life[i]) {
        rp.active[i] = 0;
        rp.alpha[i] = 0;
        continue;
      }
      rp.r[i] = rp.speed[i] * age;
      const fin = Math.min(1, age / RIPPLES.fadeIn);
      const fout = (1 - age / rp.life[i]) ** 1.5;
      rp.alpha[i] = 0.9 * fin * fout * (0.6 + 0.4 * this.opts.intensity);
      const cover = (2 * Math.PI * Math.max(rp.r[i], rp.thick[i]) * 2 * rp.thick[i] * 0.6) / area;
      lum += rp.alpha[i] * rp.lum[i] * cover * (1 + BLOOM_GAIN);
      red += rp.alpha[i] * rp.red[i] * cover * (1 + BLOOM_GAIN);
    }

    // ---- Constellation: stars twinkle in and fade slowly; lines draw in, fading with the older star ----
    const cs = this.constellation;
    const D = CONSTELLATION;
    const gain = 0.95 * (0.65 + 0.35 * this.opts.intensity);
    let ns = 0;
    let nl = 0;
    for (const st of cs.stars) {
      if (!st.active) continue;
      st.age += dt;
      if (st.age >= st.life) {
        st.active = false;
        st.alpha = 0;
        if (cs.last === st) cs.last = null;
        continue;
      }
      st.alpha = starAlpha(st.age, st.life) * gain;
      cs.starBuf.set([st.x, st.y, Math.min(1, st.alpha), st.size], ns * 4);
      cs.starRgb.set(st.rgb, ns * 3);
      ns++;
      // Core + halo of the star shader cover about 5.1·size² at full intensity.
      const cover = (5.1 * st.size * st.size) / area;
      lum += st.alpha * st.lum * cover * (1 + BLOOM_GAIN);
      red += st.alpha * st.red * cover * (1 + BLOOM_GAIN);
      const ln = st.link;
      if (ln) {
        const drawn = Math.min(1, st.age / D.drawSeconds);
        const prevAlpha = starAlpha(st.age + ln.ageOffset, ln.life);
        const la = D.lineAlpha * gain * Math.min(prevAlpha, starAlpha(Math.max(st.age, D.twinkleFor), st.life));
        if (la > 0.002) {
          const x2 = ln.x + (st.x - ln.x) * drawn;
          const y2 = ln.y + (st.y - ln.y) * drawn;
          cs.lineBuf.set([ln.x, ln.y, x2, y2], nl * 4);
          cs.lineA.set([ln.rgb[0], ln.rgb[1], ln.rgb[2], la], nl * 4);
          cs.lineB.set([st.rgb[0], st.rgb[1], st.rgb[2], la], nl * 4);
          nl++;
          const len = Math.hypot(x2 - ln.x, y2 - ln.y);
          const lc = (len * D.lineWidth * 2.4) / area;
          lum += la * ((ln.lum + st.lum) / 2) * lc * (1 + BLOOM_GAIN);
          red += la * ((ln.red + st.red) / 2) * lc * (1 + BLOOM_GAIN);
        }
      }
    }
    if (style === 'constellation') {
      // Background dust: faint, slow, gray; it never carries color so it can't be mistaken for a note.
      for (let i = 0; i < D.dust; i++) {
        const al = cs.dust[i * 4 + 3] * (1 + 0.3 * Math.sin(now * 0.5 + cs.dust[i * 4 + 2]));
        cs.starBuf.set([cs.dust[i * 4] * this.opts.aspect, cs.dust[i * 4 + 1], al, D.dustSize], ns * 4);
        cs.starRgb.set([0.82, 0.84, 0.9], ns * 3);
        ns++;
        lum += al * 0.7 * ((5.1 * D.dustSize * D.dustSize) / area);
      }
    }
    cs.starCount = ns;
    cs.lineCount = nl;

    lum = Math.min(lum, 1);
    this.rawLuminance = lum;

    const shownLum = this.lumLimiter.step(Math.min(lum, SAFETY.maxSceneLuminance), dt, now);
    const shownRed = this.redLimiter.step(red, dt, now);
    const gLum = lum > 1e-5 ? shownLum / lum : 1;
    const gRed = red > 1e-5 ? shownRed / red : 1;
    this.exposure = Math.max(0, Math.min(1, gLum, gRed));
    this.shownLuminance = bgLum + (lum - bgLum) * this.exposure;
  }
}

/** Streak length in seconds of travel (also used by the renderer). */
export const STREAK_SECONDS = 0.1;
