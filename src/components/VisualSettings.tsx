import { type WorldSettings } from '../visuals/worlds/types';
type Props = {
  settings: WorldSettings;
  update(v: Partial<WorldSettings>): void;
  intensity: number;
  setIntensity(v: number): void;
  reduced: boolean;
  toggleReduced(): void;
  stereo: boolean;
  toggleStereo(): void;
  personal: boolean;
  hasColors: boolean;
  palette(v: boolean): void;
  calibrate(): void;
};
export default function VisualSettings(p: Props) {
  return (
    <>
      <label className="setting-line">
        Visual intensity{' '}
        <input
          type="range"
          min=".2"
          max="1"
          step=".05"
          value={p.intensity}
          onChange={(e) => p.setIntensity(+e.target.value)}
        />
      </label>
      <button className="setting-switch" aria-pressed={p.reduced} onClick={p.toggleReduced}>
        Reduce motion <span>{p.reduced ? 'On' : 'Off'}</span>
      </button>
      {p.hasColors ? (
        <div className="palette-pick" role="group" aria-label="Color mapping">
          <button aria-pressed={p.personal} onClick={() => p.palette(true)}>
            Your colors
          </button>
          <button aria-pressed={!p.personal} onClick={() => p.palette(false)}>
            Default colors
          </button>
        </div>
      ) : (
        <div className="setting-note">
          <p>These colors use generic associations. Your own responses create a personal palette.</p>
          <button onClick={p.calibrate}>Find your own colors</button>
        </div>
      )}
      <details>
        <summary>Advanced settings</summary>
        <button className="setting-switch" aria-pressed={p.stereo} onClick={p.toggleStereo}>
          Left/right positioning <span>{p.stereo ? 'On' : 'Off'}</span>
        </button>
        <label className="setting-line">
          Butterfly density
          <input
            type="range"
            min="0"
            max="1"
            step=".1"
            value={p.settings.density}
            onChange={(e) => p.update({ density: +e.target.value })}
          />
        </label>
        {(
          [
            ['trails', 'Butterfly trails'],
            ['deer', 'Show deer'],
            ['flowers', 'Footstep flowers'],
            ['animation', 'Forest motion'],
          ] as const
        ).map(([key, label]) => (
          <label className="setting-line" key={key}>
            {label}
            <input
              type="checkbox"
              checked={p.settings[key]}
              onChange={(e) => p.update({ [key]: e.target.checked })}
            />
          </label>
        ))}
        <label className="setting-line">
          Show audio analysis
          <input
            type="checkbox"
            checked={p.settings.diagnostics}
            onChange={(e) => p.update({ diagnostics: e.target.checked })}
          />
        </label>
        <label className="setting-line">
          Rendering quality
          <select
            value={p.settings.quality}
            onChange={(e) => p.update({ quality: e.target.value as WorldSettings['quality'] })}
          >
            <option value="auto">Automatic</option>
            <option value="low">Low</option>
            <option value="high">High</option>
          </select>
        </label>
      </details>
    </>
  );
}
