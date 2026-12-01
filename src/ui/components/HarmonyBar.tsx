import { chordDescription, keyName, surpriseText } from '../../i18n/music';
import { showGhost, surprise } from '../harmony-service';
import { useT } from '../i18n';
import { useHarmony } from '../store/harmony-store';
import { useSettings } from '../store/settings';
import { BluesGuide } from './BluesGuide';
import { NumeralLink } from './NumeralLink';
import { Chip, chipId } from './HarmonyPanel';

/** Harmonie-Leiste oben auf der Bühne (freies Spiel): Akkord groß, darunter Tonart und Folgeakkorde. */
export function HarmonyBar() {
  const t = useT();
  const enabled = useSettings((s) => s.harmonyFree);
  const { chord, chordSounding, chordNumeral, dyadAmbiguous, key, suggestions } = useHarmony();
  const reason = suggestions.find((c) => c.reason)?.reason;
  if (!enabled) return null;
  return (
    <div className={`harmony-bar${chordSounding ? ' sounding' : ''}`}>
      <div className="hb-chord">
        {chord ? (
          <span className="hb-symbol">
            {chord.dyad?.assumed && <span aria-hidden="true">≈ </span>}
            {chord.symbol}
          </span>
        ) : (
          <span className="hb-symbol hb-empty" aria-label={t.harmony.noChord} />
        )}
        {chordNumeral && <NumeralLink numeral={chordNumeral} />}
      </div>
      <div className="hb-meta">
        {key ? <strong>{keyName(key, t)}</strong> : <span>{t.harmony.keyUnknown}</span>}
        {chord && <span>{chordDescription(chord, t)}</span>}
        {chord && !chordSounding && <span>{t.harmony.lastPlayed}</span>}
        {dyadAmbiguous && <span>{t.harmony.dyadAmbiguous}</span>}
        {!chord && !dyadAmbiguous && key && <span>{t.harmony.playThree}</span>}
      </div>
      {suggestions.length > 0 && (
        <div className="hb-next">
          <span className="hb-label">{t.harmony.next}</span>
          <div
            className="chips"
            onMouseLeave={() => useHarmony.getState().pinned === null && showGhost(null)}
          >
            {suggestions.map((c) => (
              <Chip key={chipId('bar', c)} chip={c} id={chipId('bar', c)} />
            ))}
          </div>
          <button className="btn small hb-surprise" onClick={surprise} title={t.harmony.surpriseTitle}>
            {t.harmony.surprise}
          </button>
        </div>
      )}
      {key && reason && <p className="hb-reason">{surpriseText(reason, key, t)}</p>}
      <BluesGuide />
    </div>
  );
}
