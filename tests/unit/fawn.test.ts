import { describe, expect, it } from 'vitest';
import { FAWN_LEGS, legPose } from '../../src/visuals/fawnSprite';
import RIG from '../../src/visuals/fawnRig.json';

describe('fawn rig', () => {
  it('stands exactly as painted at rest', () => {
    for (const leg of Object.values(FAWN_LEGS)) {
      const pose = legPose(leg, 1.3, 0, 0);
      expect(Math.abs(pose.angle) + pose.bend).toBe(0);
    }
  });
  it('walks in a lateral sequence, a quarter cycle apart', () => {
    const phases = ['hindNear', 'frontNear', 'hindFar', 'frontFar'].map((n) => FAWN_LEGS[n as keyof typeof FAWN_LEGS].phase);
    phases.forEach((p, i) => expect(p).toBeCloseTo((i * Math.PI) / 2));
  });
  it('lifts a hoof only while that leg swings forward', () => {
    for (const leg of Object.values(FAWN_LEGS))
      for (let s = 0; s < Math.PI * 2; s += 0.1) {
        const pose = legPose(leg, s, 1, 0);
        expect(Math.abs(pose.angle)).toBeLessThanOrEqual(0.23);
        if (Math.cos(s + leg.phase) <= 0) expect(pose.bend).toBe(0);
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
