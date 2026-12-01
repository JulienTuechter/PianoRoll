/** „Überrasche mich“: ein Akkord außerhalb der Leiter (Tauschakkord oder Zwischendominante). */
import type { DetectedChord } from '../chord-detection/chord';
import { pc, type Mode, type MusicalKey } from '../key-detection/key';
import { degree, type ScaleChord } from './degrees';
import { chordFromScale, type ChordSuggestion } from './harmony';
import { drawChords, type Rng, type SuggestionMemory } from './variation';

/** Erklärung, sprachneutral: Tauschakkord aus der gleichnamigen Tonart oder Dominante zu `target` */
export type SurpriseReason =
  { kind: 'borrowed' } | { kind: 'neapolitan' } | { kind: 'secondary'; target: string };

export interface SurpriseChord extends ChordSuggestion {
  reason: SurpriseReason;
}

/** Auswahl aus dem Stufenvorrat: [Stufe, Gewicht] */
const CHOICES: Record<Mode, readonly (readonly [string, number])[]> = {
  major: [
    ['iv', 18],
    ['♭VI', 16],
    ['♭VII', 16],
    ['♭III', 12],
    ['v', 6],
    ['V7/V', 14],
    ['V7/vi', 14],
    ['V7/ii', 12],
    ['V7/IV', 10],
    ['V7/iii', 6],
  ],
  minor: [
    ['IV', 18],
    ['♭II', 14],
    ['I', 10],
    ['ii', 10],
    ['V7/iv', 14],
    ['V7/V', 14],
    ['V7/VI', 12],
  ],
};

function reasonFor(d: ScaleChord): SurpriseReason {
  if (d.target) return { kind: 'secondary', target: d.target };
  return { kind: d.numeral === '♭II' ? 'neapolitan' : 'borrowed' };
}

export function surpriseDegrees(mode: Mode): (ScaleChord & { weight: number })[] {
  return CHOICES[mode].flatMap(([numeral, weight]) => {
    const d = degree(mode, numeral);
    return d ? [{ ...d, weight }] : [];
  });
}

/**
 * Zieht einen leiterfremden Akkord, der weder der aktuelle ist noch schon unter den Vorschlägen steht
 * (`exclude`: Akkordsymbole).
 */
export function surpriseChord(
  current: Pick<DetectedChord, 'rootPc'> | null,
  key: MusicalKey,
  opts: { rng?: Rng; memory?: SuggestionMemory | undefined; exclude?: readonly string[] } = {},
): SurpriseChord | null {
  const defs = surpriseDegrees(key.mode);
  const total = defs.reduce((s, d) => s + d.weight, 0);
  const pool = defs
    .map((d) => ({ ...chordFromScale(d, key), probability: d.weight / total, reason: reasonFor(d) }))
    .filter((c) => !current || c.rootPc !== pc(current.rootPc))
    .filter((c) => !opts.exclude?.includes(c.symbol));
  return drawChords(pool, 1, { variety: 0.5, rng: opts.rng ?? Math.random, memory: opts.memory })[0] ?? null;
}
