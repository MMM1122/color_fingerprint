import { describe, expect, it } from 'vitest';
import { FAWN_HEIGHT, FAWN_LEGS, legPose } from '../../src/visuals/fawnSprite';
import { STRIDE_PER_UNIT } from '../../src/visuals/deer';
import RIG from '../../src/visuals/fawnRig.json';

describe('fawn rig', () => {
  it('stands exactly as painted at rest', () => {
    for (const leg of Object.values(FAWN_LEGS)) {
      const pose = legPose(leg, 1.3, 0, 0);
      expect(Math.abs(pose.angle) + pose.bend).toBe(0);
      expect(pose.stretch).toBe(1);
    }
  });
  it('walks in a lateral sequence, a quarter cycle apart', () => {
    const phases = ['hindNear', 'frontNear', 'hindFar', 'frontFar'].map((n) => FAWN_LEGS[n as keyof typeof FAWN_LEGS].phase);
    phases.forEach((p, i) => expect(p).toBeCloseTo((i * Math.PI) / 2));
  });
  it('lifts a hoof only while that leg swings forward, and keeps swings modest', () => {
    for (const leg of Object.values(FAWN_LEGS))
      for (let s = 0; s < Math.PI * 2; s += 0.05) {
        const pose = legPose(leg, s, 1, 0);
        expect(Math.abs(pose.angle)).toBeLessThan(0.35);
        const u = (((s + leg.phase) / (2 * Math.PI)) % 1 + 1) % 1;
        if (u < 0.6) expect(pose.bend).toBe(0);
      }
  });
  it('keeps a planted hoof still on the ground while the body walks over it', () => {
    // Body travel per stride radian, in painting pixels.
    const perRadian = (1 / STRIDE_PER_UNIT) * (RIG.body[3] / FAWN_HEIGHT);
    for (const leg of Object.values(FAWN_LEGS)) {
      const hoof = (s: number) => {
        const { angle, stretch } = legPose(leg, s, 1, 0);
        const dx = leg.hoof[0] - leg.pivot[0], dy = leg.hoof[1] - leg.pivot[1];
        const c = Math.cos(angle), n = Math.sin(angle);
        return { x: c * dx + n * dy + s * perRadian, y: (-n * dx + c * dy) * stretch };
      };
      const start = -leg.phase + 0.05; // just after this hoof touches down
      const a = hoof(start), b = hoof(start + 2);
      expect(Math.abs(b.x - a.x)).toBeLessThan(0.5);
      expect(Math.abs(b.y - (leg.hoof[1] - leg.pivot[1]))).toBeLessThan(0.5);
    }
  });
  it('trots on diagonal pairs', () => {
    for (let s = 0; s < 6; s += 0.3) {
      expect(legPose(FAWN_LEGS.hindNear, s, 1, 0, 1).angle).toBeCloseTo(
        legPose({ ...FAWN_LEGS.frontFar, hoof: FAWN_LEGS.hindNear.hoof, pivot: FAWN_LEGS.hindNear.pivot }, s, 1, 0, 1).angle,
      );
    }
  });
  it('keeps each leg in its own atlas cell, clear of the body', () => {
    const cells = Object.values(RIG.legs).map((l) => l.atlas);
    for (const [x, y, w, h] of cells) {
      expect(y).toBeGreaterThanOrEqual(RIG.body[3]);
      expect(x + w).toBeLessThanOrEqual(RIG.width);
      expect(y + h).toBeLessThanOrEqual(RIG.height);
    }
    for (let i = 0; i < cells.length; i++)
      for (let j = i + 1; j < cells.length; j++)
        expect(cells[i][0] + cells[i][2] <= cells[j][0] || cells[j][0] + cells[j][2] <= cells[i][0]).toBe(true);
  });
});
