import { useT } from '../i18n';
import {
  FX_INTENSITY_MAX,
  FX_INTENSITY_MIN,
  FX_SCHEMES,
  useSettings,
  type FxScheme,
} from '../store/settings';

/** Effekte der WebGL-Bühne: Farbschema, Stärke und einzelne Effekte. Nur mit Animationen wirksam. */
export function EffectSettings() {
  const t = useT();
  const s = useSettings();
  const off = !s.animations;
  const fx = t.settings.fx;

  return (
    <div className="fx-settings">
      <label className="field">
        {fx.scheme}
        <select
          value={s.fxScheme}
          disabled={off}
          onChange={(e) => s.update({ fxScheme: e.target.value as FxScheme })}
        >
          {FX_SCHEMES.map((id) => (
            <option key={id} value={id}>
              {fx.schemes[id]}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        {fx.intensity(Math.round(s.fxIntensity * 100))}
        <input
          type="range"
          min={FX_INTENSITY_MIN}
          max={FX_INTENSITY_MAX}
          step={0.05}
          value={s.fxIntensity}
          disabled={off}
          onChange={(e) => s.update({ fxIntensity: Number(e.target.value) })}
        />
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={s.fxSmoke}
          disabled={off}
          onChange={(e) => s.update({ fxSmoke: e.target.checked })}
        />
        {fx.smoke}
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={s.fxShockwave}
          disabled={off}
          onChange={(e) => s.update({ fxShockwave: e.target.checked })}
        />
        {fx.shockwave}
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={s.fxShake}
          disabled={off}
          onChange={(e) => s.update({ fxShake: e.target.checked })}
        />
        {fx.shake}
      </label>
      <p className="help">{fx.help}</p>
    </div>
  );
}
