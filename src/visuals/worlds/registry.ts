import type { TrackId } from '../../audio/tracks';
import type { Environment, WorldFactory, WorldId } from './types';
export interface WorldEntry {
  id: WorldId;
  name: string;
  chinese: string;
  description: string;
  atmosphere: string;
  preview: string;
  backdrop: string;
  picks: TrackId[];
  create: WorldFactory;
  quality: readonly ['auto', 'low', 'high'];
  effects: string;
}
function entry(
  id: WorldId,
  name: string,
  chinese: string,
  description: string,
  atmosphere: string,
  picks: TrackId[],
  effects: string,
  create: WorldFactory,
): WorldEntry {
  return {
    id,
    name,
    chinese,
    description,
    atmosphere,
    picks,
    effects,
    create,
    quality: ['auto', 'low', 'high'],
    preview: '/scenes/multiverse/' + id + '-preview.jpg',
    backdrop: id === 'forest' ? '/scenes/forest/moonlit-clearing.jpg' : '/scenes/multiverse/' + id + '.jpg',
  };
}
export const worlds = {
  forest: entry(
    'forest',
    'Enchanted Forest',
    '幻音之森',
    'Wake the butterflies in a moonlit clearing.',
    'Piano & woodland waltzes',
    ['yinyun', 'childhood'],
    'Butterflies and blooms',
    () => import('./forest').then((m) => m.create()),
  ),
  ocean: entry(
    'ocean',
    'Ocean of Sound',
    '深海幻音',
    'Follow a current under the kelp canopy.',
    'Ethereal piano & ambient',
    ['aurora', 'growing-up'],
    'Jellyfish and water rings',
    () => import('./ocean').then((m) => m.create()),
  ),
  cosmos: entry(
    'cosmos',
    'Cosmic Symphony',
    '宇宙交响',
    'Trace a constellation from a melody.',
    'Cinematic strings & synths',
    ['aurora', 'childhood'],
    'Melodic constellations',
    () => import('./cosmos').then((m) => m.create()),
  ),
  ink: entry(
    'ink',
    'Echoes of Ink',
    '山水有声',
    'Let a phrase soak into the paper.',
    'Quiet passages & plucked strings',
    ['tea', 'growing-up'],
    'Pigment and brushwork',
    () => import('./ink').then((m) => m.create()),
  ),
  garden: entry(
    'garden',
    'Garden of Memories',
    '记忆花园',
    'Grow a flower from each musical seed.',
    'Gentle grooves & acoustic piano',
    ['wonderful', 'childhood'],
    'Seeds and flowering stems',
    () => import('./garden').then((m) => m.create()),
  ),
};
export function artistic(id: Environment): id is WorldId {
  return Object.hasOwn(worlds, id);
}
export function worldName(id: Environment) {
  return artistic(id)
    ? worlds[id].chinese + ' · ' + worlds[id].name
    : id === 'projector'
      ? 'Camera view'
      : 'Plain background';
}
