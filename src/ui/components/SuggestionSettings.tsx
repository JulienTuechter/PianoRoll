import { isStyleId, STYLE_IDS, VOICING_PREFS } from '../../core/harmony-suggestions/styles';
import { useT } from '../i18n';
import { useSettings } from '../store/settings';

/** Vorgaben für die Vorschläge im freien Spiel (Seitenleiste und Einstellungen). */
export function SuggestionSettings() {
  const t = useT();
  const variety = useSettings((s) => s.harmonyVariety);
  const style = useSettings((s) => s.harmonyStyle);
  const blues12 = useSettings((s) => s.harmonyBlues12);
  const voicing = useSettings((s) => s.harmonyVoicing);
  const update = useSettings((s) => s.update);
  return (
    <>
      <label className="field">
        {t.harmony.style}
        <select
          value={style}
          onChange={(e) => isStyleId(e.target.value) && update({ harmonyStyle: e.target.value })}
        >
          {STYLE_IDS.map((id) => (
            <option key={id} value={id}>
              {t.harmony.styles[id]}
            </option>
          ))}
        </select>
      </label>
      {style === 'blues' && (
        <label className="check">
          <input
            type="checkbox"
            checked={blues12}
            onChange={(e) => update({ harmonyBlues12: e.target.checked })}
          />
          {t.harmony.blues12}
        </label>
      )}
      <label className="field" title={t.harmony.varietyHelp}>
        {t.harmony.variety(t.pct(Math.round(variety * 100)))}
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={variety}
          onChange={(e) => update({ harmonyVariety: Number(e.target.value) })}
        />
      </label>
      <div className="field" title={t.harmony.voicingHelp}>
        {t.harmony.voicing}
        <div className="seg" role="group" aria-label={t.harmony.voicing}>
          {VOICING_PREFS.map((v) => (
            <button
              key={v}
              type="button"
              className={voicing === v ? 'on' : ''}
              aria-pressed={voicing === v}
              onClick={() => update({ harmonyVoicing: v })}
            >
              {t.harmony.voicings[v]}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
