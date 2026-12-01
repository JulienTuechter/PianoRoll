import { BLUES_12 } from '../../core/harmony-suggestions/styles';
import { resetBlues } from '../harmony-service';
import { useT } from '../i18n';
import { useHarmony } from '../store/harmony-store';
import { useSettings } from '../store/settings';

/** Stil Blues: die zwölf Takte als Raster, der nächste Takt ist hervorgehoben. */
export function BluesGuide() {
  const t = useT();
  const active = useSettings((s) => s.harmonyStyle === 'blues' && s.harmonyBlues12);
  const key = useHarmony((h) => h.key);
  const bar = useHarmony((h) => h.bluesBar);
  if (!active || !key) return null;
  return (
    <div className="blues-guide">
      <ol aria-label={t.harmony.bluesGuide}>
        {BLUES_12[key.mode].map((numeral, i) => (
          <li key={i} aria-current={i === bar ? 'step' : undefined} title={t.common.measure(i + 1)}>
            {i === bar && <span aria-hidden="true">▸ </span>}
            {numeral}
          </li>
        ))}
      </ol>
      <button className="btn small" onClick={resetBlues}>
        {t.harmony.bluesReset}
      </button>
    </div>
  );
}
