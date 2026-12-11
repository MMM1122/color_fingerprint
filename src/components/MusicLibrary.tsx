import { useState } from 'react';
import { COLLECTIONS, TRACKS, type Collection, type TrackId } from '../audio/tracks';
import { load, save } from '../storage/local';
import { Icon, IconButton } from './Icons';
export const timeLabel = (s: number) =>
  Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
import { artistic, worlds } from '../visuals/worlds/registry';
import type { Environment } from '../visuals/worlds/types';
type Props = {
  view: Environment;
  source: string;
  playing: boolean;
  onSelect(id: TrackId | 'mic' | 'file'): void;
  onUpload(): void;
  file: string | null;
};
export default function MusicLibrary({ source, playing, onSelect, onUpload, file, view }: Props) {
  const [filter, setFilter] = useState<Collection | 'Favorites' | 'All' | 'World picks'>('All');
  const [favorites, setFavorites] = useState<TrackId[]>(() => {
    const stored = load<TrackId[]>('favoriteTracks');
    return Array.isArray(stored) ? stored : [];
  });
  function favorite(id: TrackId) {
    const next = favorites.includes(id) ? favorites.filter((v) => v !== id) : [...favorites, id];
    save('favoriteTracks', next);
    setFavorites(next);
  }
  const tracks = TRACKS.filter(
    (t) =>
      (filter === 'World picks' && artistic(view) && worlds[view].picks.includes(t.id)) ||
      filter === 'All' ||
      (filter === 'Favorites' ? favorites.includes(t.id) : t.collection === filter),
  );
  return (
    <>
      <label className="setting-line">
        Collection
        <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
          {['All', ...(artistic(view) ? ['World picks'] : []), 'Favorites', ...COLLECTIONS].map((c) => (
            <option key={c} value={c}>
              {c === 'World picks' && artistic(view) ? worlds[view].name + ' picks' : c}
            </option>
          ))}
        </select>
      </label>
      <div className="library-list">
        {tracks.map((t) => (
          <div className="track-row" key={t.id} data-current={source === t.id}>
            <button onClick={() => onSelect(t.id)} aria-current={source === t.id ? 'true' : undefined}>
              <strong lang={t.lang}>{t.title}</strong>
              <small>
                {source === t.id && playing ? 'Playing · ' : ''}
                {t.artist} · {filter === 'All' ? t.collection + ' · ' : ''}
                {timeLabel(t.duration)}
              </small>
            </button>
            <IconButton
              name="heart"
              label={'Favorite ' + t.title}
              aria-pressed={favorites.includes(t.id)}
              onClick={() => favorite(t.id)}
            />
          </div>
        ))}
      </div>
      {!tracks.length && <p className="quiet">Use the heart beside a track to save it here.</p>}
      <div className="library-sources">
        <button onClick={onUpload}>
          <Icon name="upload" /> Open audio or MIDI
        </button>
        <button onClick={() => onSelect('mic')}>
          <Icon name="mic" /> Microphone
        </button>
      </div>
      {file && (
        <button className="link" onClick={() => onSelect('file')}>
          {file}
        </button>
      )}
      <small>
        Audio and MIDI files stay on this device. Recorded audio uses estimated onsets and dominant pitches.
        MIDI uses the score with four approximate instrument voices.
      </small>
    </>
  );
}
