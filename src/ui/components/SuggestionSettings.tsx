import { useT } from '../i18n';
import { useSettings } from '../store/settings';

/** Vorgaben für die Vorschläge im freien Spiel (Seitenleiste und Einstellungen). */
export function SuggestionSettings() {
  const t = useT();
  const variety = useSettings((s) => s.harmonyVariety);
  const update = useSettings((s) => s.update);
  return (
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
  );
}
