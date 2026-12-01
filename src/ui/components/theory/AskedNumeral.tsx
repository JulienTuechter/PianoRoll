import type { MusicalKey } from '../../../core/key-detection/key';
import { numeralFacts, pretty } from '../../../core/theory/music';
import { keyName } from '../../../i18n/music';
import { useT } from '../../i18n';

/** Kurzantwort auf „Was bedeutet V7?“, darunter folgt die passende Lektion. */
export function AskedNumeral({ numeral, musicalKey }: { numeral: string; musicalKey: MusicalKey }) {
  const t = useT();
  const f = numeralFacts(musicalKey, numeral);
  if (!f) return null;
  return (
    <div className="asked" role="status">
      <strong>{t.theory.ask(numeral)}</strong>{' '}
      {t.theory.askAnswer(numeral, keyName(musicalKey, t), pretty(f.symbol), t.theory.fn[f.fn])}{' '}
      {f.target ? t.harmony.reasonSecondary(f.target) : t.theory.fnMeaning[f.fn]}
    </div>
  );
}
