import { VISUAL_STYLES } from '../visuals/particles';
import { artistic, worlds } from '../visuals/worlds/registry';
import type { Environment, Effect, WorldSettings } from '../visuals/worlds/types';
type Props = {
  view: Environment;
  setView(v: Environment): void;
  style: Effect;
  setStyle(v: Effect): void;
  reduced: boolean;
  webgl: boolean;
  settings: WorldSettings;
  update(v: Partial<WorldSettings>): void;
  clear(): void;
  replay(): void;
  capture(): void;
  canReplay: boolean;
};
export default function SceneSelector(p: Props) {
  return (
    <>
      <div className="world-gallery" aria-label="Musical worlds">
        {Object.values(worlds).map((w) => (
          <button
            key={w.id}
            type="button"
            aria-pressed={p.view === w.id}
            className="world-card"
            onClick={() => p.setView(w.id)}
          >
            <img src={w.preview} alt="" width="152" height="88" loading="lazy" />
            <span>
              <small lang="zh">{w.chinese}</small>
              <strong>{w.name}</strong>
              <span>{w.description}</span>
              <em>{w.atmosphere}</em>
            </span>
          </button>
        ))}
      </div>
      <label className="setting-line">
        Environment
        <select value={p.view} onChange={(e) => p.setView(e.target.value as Environment)}>
          {Object.values(worlds).map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
          <option value="associator">Plain background</option>
          <option disabled={!p.webgl} value="projector">
            Camera view
          </option>
        </select>
      </label>
      <label className="setting-line">
        Visual effect
        <select
          value={p.reduced ? 'glow' : p.style}
          disabled={p.reduced || !p.webgl}
          onChange={(e) => p.setStyle(e.target.value as Effect)}
        >
          <option value="auto">Auto — World Effects</option>
          {VISUAL_STYLES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      {p.view === 'ink' && (
        <label className="setting-line">
          Ink-night paper
          <input
            type="checkbox"
            checked={p.settings.night}
            onChange={(e) => p.update({ night: e.target.checked })}
          />
        </label>
      )}
      {p.view === 'garden' && (
        <>
          <label className="setting-line">
            Garden mode
            <select
              value={p.settings.memory ? 'memory' : 'living'}
              onChange={(e) => p.update({ memory: e.target.value === 'memory' })}
            >
              <option value="memory">Memory Garden</option>
              <option value="living">Living Garden</option>
            </select>
          </label>
          <label className="setting-line">
            Keep plants across songs
            <input
              type="checkbox"
              checked={p.settings.retain}
              onChange={(e) => p.update({ retain: e.target.checked })}
            />
          </label>
        </>
      )}
      {artistic(p.view) && p.webgl && (
        <div className="art-actions">
          <button onClick={p.capture}>Capture My World</button>
          {(p.view === 'ink' || p.view === 'garden') && (
            <>
              <button onClick={p.clear}>Clear artwork</button>
              <button disabled={!p.canReplay} onClick={p.replay}>
                Replay from blank
              </button>
            </>
          )}
        </div>
      )}
      {p.reduced && <p className="quiet">Reduced motion is on. Change it in Settings.</p>}
      {p.view === 'projector' && <p className="quiet">Your camera stays on this device.</p>}
    </>
  );
}
