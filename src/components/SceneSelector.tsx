import { VISUAL_STYLES, type VisualStyle } from '../visuals/particles';
import type { Environment } from '../visuals/forest';
export default function SceneSelector(p: {
  view: Environment;
  setView(v: Environment): void;
  style: VisualStyle;
  setStyle(v: VisualStyle): void;
  reduced: boolean;
  webgl: boolean;
}) {
  return (
    <>
      <label className="setting-line">
        Environment
        <select value={p.view} onChange={(e) => p.setView(e.target.value as Environment)}>
          <option value="forest">Enchanted Forest</option>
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
          onChange={(e) => p.setStyle(e.target.value as VisualStyle)}
        >
          {VISUAL_STYLES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      {p.reduced && <p className="quiet">Reduced motion uses soft glow. You can change it in Settings.</p>}
      {p.view === 'projector' && <p className="quiet">Your camera stays on this device.</p>}
    </>
  );
}
