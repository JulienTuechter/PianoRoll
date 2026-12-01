import { useT } from '../i18n';
import { useHarmony } from '../store/harmony-store';
import { askNumeral } from '../theory-service';

/** Stufe des gespielten Akkords; ein Klick erklärt sie im Lernmodus. */
export function NumeralLink({ numeral }: { numeral: string }) {
  const t = useT();
  const key = useHarmony((h) => h.key);
  if (!key) return <span className="chord-numeral">{numeral}</span>;
  return (
    <button
      className="chord-numeral"
      onClick={() => askNumeral(numeral, key)}
      title={t.theory.ask(numeral)}
      aria-label={`${numeral}: ${t.theory.ask(numeral)}`}
    >
      {numeral}
    </button>
  );
}
