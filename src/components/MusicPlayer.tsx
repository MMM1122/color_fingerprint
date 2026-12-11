import { Icon, IconButton } from './Icons';
import { timeLabel } from './MusicLibrary';
import type { TrackInfo } from '../audio/tracks';

type Props = {
  track?: TrackInfo;
  title: string;
  artist: string;
  playing: boolean;
  mic: boolean;
  busy: boolean;
  position: number;
  duration: number;
  volume: number;
  repeat: boolean;
  shuffle: boolean;
  library: boolean;
  toggle(): void;
  previous(): void;
  next(): void;
  seek(v: number): void;
  changeVolume(v: number): void;
  toggleRepeat(): void;
  toggleShuffle(): void;
  openLibrary(): void;
};
export default function MusicPlayer(p: Props) {
  const recording = p.track && 'file' in p.track ? p.track : null;
  return (
    <>
      <div className="track-identity">
        <span className="album-art" aria-hidden="true">
          <Icon name="print" />
        </span>
        <div>
          <strong lang={p.track?.lang}>{p.title}</strong>
          <small>
            {p.artist}
            {recording?.source && (
              <>
                {' '}
                ·{' '}
                <a href={recording.source} target="_blank" rel="noreferrer">
                  Artist site
                </a>{' '}
                ·{' '}
                <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
                  CC BY 4.0
                </a>
              </>
            )}
          </small>
        </div>
      </div>
      <div className="transport-buttons">
        <IconButton name="shuffle" label="Shuffle" aria-pressed={p.shuffle} onClick={p.toggleShuffle} />
        <IconButton name="previous" label="Previous track" onClick={p.previous} />
        <IconButton
          className="play-disc"
          name={p.playing ? 'pause' : 'play'}
          disabled={p.busy}
          label={p.mic ? (p.playing ? 'Stop listening' : 'Listen') : p.playing ? 'Pause' : 'Play'}
          onClick={p.toggle}
        />
        <IconButton name="next" label="Next track" onClick={p.next} />
        <IconButton name="repeat" label="Repeat track" aria-pressed={p.repeat} onClick={p.toggleRepeat} />
      </div>
      <div className="mix-buttons">
        <label className="volume">
          <Icon name="volume" />
          <input
            aria-label="Volume"
            type="range"
            min="0"
            max="1"
            step=".01"
            value={p.volume}
            onChange={(e) => p.changeVolume(+e.target.value)}
          />
        </label>
        <IconButton name="playlist" label="Music library" aria-expanded={p.library} onClick={p.openLibrary} />
      </div>
      {!p.mic && (
        <label className="playhead">
          <span>{timeLabel(p.position)}</span>
          <input
            aria-label="Playback position"
            type="range"
            min="0"
            max={p.duration || 1}
            step=".1"
            disabled={!p.duration}
            value={Math.min(p.position, p.duration)}
            onChange={(e) => p.seek(+e.target.value)}
          />
          <span>{timeLabel(p.duration)}</span>
        </label>
      )}
    </>
  );
}
