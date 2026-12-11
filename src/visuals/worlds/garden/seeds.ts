import { clamp, type Mark } from '../shared/composition';
export const PLANT_CAPACITY = 72;
export const stages = ['seed', 'germination', 'sprout', 'stem', 'bud', 'bloom', 'mature', 'decay'] as const;
export function growth(seed: Mark, clock: number, memory: boolean, reduced: boolean) {
  const age = Math.max(0, clock - seed.born);
  const progress = clamp(age / ((6 + Math.min(4, seed.duration)) * (reduced ? 1.36 : 1)));
  const lifetime = 65 + seed.velocity * 60 + Math.min(seed.duration, 6) * 4;
  const opacity = memory ? 1 : clamp((lifetime + 15 - age) / 15);
  const stage =
    opacity < 1
      ? 7
      : progress < 0.065
        ? 0
        : progress < 0.15
          ? 1
          : progress < 0.28
            ? 2
            : progress < 0.55
              ? 3
              : progress < 0.72
                ? 4
                : progress < 1
                  ? 5
                  : 6;
  return {
    stage: stages[stage],
    stem: clamp((progress - 0.065) / 0.53),
    bloom: clamp((progress - 0.53) / 0.47),
    opacity,
  };
}
