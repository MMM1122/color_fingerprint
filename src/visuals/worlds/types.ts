import type { Group } from 'three';
import type { FieldInput, ParticleField, VisualStyle } from '../particles';
import type { Timbre, Oklch } from '../../types';

export type WorldId = 'forest' | 'ocean' | 'cosmos' | 'ink' | 'garden';
export type Environment = WorldId | 'associator' | 'projector';
export type Effect = 'auto' | VisualStyle;
export type WorldSettings = {
  density: number;
  trails: boolean;
  deer: boolean;
  flowers: boolean;
  animation: boolean;
  quality: 'auto' | 'low' | 'high';
  night: boolean;
  memory: boolean;
  retain: boolean;
  diagnostics: boolean;
};
export const worldDefaults: WorldSettings = {
  density: 1,
  trails: true,
  deer: true,
  flowers: true,
  animation: true,
  quality: 'auto',
  night: false,
  memory: true,
  retain: false,
  diagnostics: false,
};
export interface WorldNote {
  id: string;
  time: number;
  midi: number;
  velocity: number;
  duration: number;
  pan?: number;
  timbre: Timbre;
  instrument: string;
  color: Oklch;
}
export interface WorldFrame {
  position: number;
  playing: boolean;
  dt: number;
  input: FieldInput;
  field: ParticleField;
  notes: readonly WorldNote[];
  held: readonly WorldNote[];
  history: () => WorldNote[];
  generation: number;
  revision: number;
  native: boolean;
  settings: WorldSettings;
  reduced: boolean;
  intensity: number;
  aspect: number;
  width: number;
  budget: number;
}
export interface World {
  readonly id: WorldId;
  readonly group: Group;
  update(frame: WorldFrame): void;
  reset(): void;
  dispose(): void;
  light?: { luminance: number; red: number };
  expose?(gain: number): void;
}
export type WorldFactory = () => Promise<World>;
