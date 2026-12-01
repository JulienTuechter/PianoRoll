/** „Überrasche mich“: ein Akkord außerhalb der Leiter (Tauschakkord oder Zwischendominante). */
import type { DetectedChord } from '../chord-detection/chord';
import { pc, type MusicalKey } from '../key-detection/key';
import { chordFromScale, type ChordSuggestion, type ScaleChord } from './harmony';
import { drawChords, type Rng, type SuggestionMemory } from './variation';

/** Erklärung, sprachneutral: Tauschakkord aus der gleichnamigen Tonart oder Dominante zu `target` */
export type SurpriseReason =
  { kind: 'borrowed' } | { kind: 'neapolitan' } | { kind: 'secondary'; target: string };

export interface SurpriseChord extends ChordSuggestion {
  reason: SurpriseReason;
}

interface SurpriseDef extends ScaleChord {
  reason: SurpriseReason;
  weight: number;
}

const borrowed: SurpriseReason = { kind: 'borrowed' };
const to = (target: string): SurpriseReason => ({ kind: 'secondary', target });

const MAJOR: SurpriseDef[] = [
  {
    numeral: 'iv',
    interval: '4P',
    semitones: 5,
    cls: 'min',
    fn: 'subdominant',
    reason: borrowed,
    weight: 18,
  },
  {
    numeral: '♭VI',
    interval: '6m',
    semitones: 8,
    cls: 'maj',
    fn: 'subdominant',
    reason: borrowed,
    weight: 16,
  },
  {
    numeral: '♭VII',
    interval: '7m',
    semitones: 10,
    cls: 'maj',
    fn: 'subdominant',
    reason: borrowed,
    weight: 16,
  },
  { numeral: '♭III', interval: '3m', semitones: 3, cls: 'maj', fn: 'tonic', reason: borrowed, weight: 12 },
  { numeral: 'v', interval: '5P', semitones: 7, cls: 'min', fn: 'dominant', reason: borrowed, weight: 6 },
  { numeral: 'V7/V', interval: '2M', semitones: 2, cls: 'dom7', fn: 'dominant', reason: to('V'), weight: 14 },
  {
    numeral: 'V7/vi',
    interval: '3M',
    semitones: 4,
    cls: 'dom7',
    fn: 'dominant',
    reason: to('vi'),
    weight: 14,
  },
  {
    numeral: 'V7/ii',
    interval: '6M',
    semitones: 9,
    cls: 'dom7',
    fn: 'dominant',
    reason: to('ii'),
    weight: 12,
  },
  {
    numeral: 'V7/IV',
    interval: '1P',
    semitones: 0,
    cls: 'dom7',
    fn: 'dominant',
    reason: to('IV'),
    weight: 10,
  },
  {
    numeral: 'V7/iii',
    interval: '7M',
    semitones: 11,
    cls: 'dom7',
    fn: 'dominant',
    reason: to('iii'),
    weight: 6,
  },
];

const MINOR: SurpriseDef[] = [
  {
    numeral: 'IV',
    interval: '4P',
    semitones: 5,
    cls: 'maj',
    fn: 'subdominant',
    reason: borrowed,
    weight: 18,
  },
  { numeral: 'I', interval: '1P', semitones: 0, cls: 'maj', fn: 'tonic', reason: borrowed, weight: 10 },
  {
    numeral: 'ii',
    interval: '2M',
    semitones: 2,
    cls: 'min',
    fn: 'subdominant',
    reason: borrowed,
    weight: 10,
  },
  {
    numeral: '♭II',
    interval: '2m',
    semitones: 1,
    cls: 'maj',
    fn: 'subdominant',
    reason: { kind: 'neapolitan' },
    weight: 14,
  },
  {
    numeral: 'V7/iv',
    interval: '1P',
    semitones: 0,
    cls: 'dom7',
    fn: 'dominant',
    reason: to('iv'),
    weight: 14,
  },
  { numeral: 'V7/V', interval: '2M', semitones: 2, cls: 'dom7', fn: 'dominant', reason: to('V'), weight: 14 },
  {
    numeral: 'V7/VI',
    interval: '3m',
    semitones: 3,
    cls: 'dom7',
    fn: 'dominant',
    reason: to('VI'),
    weight: 12,
  },
];

export function surpriseDegrees(key: MusicalKey): readonly ScaleChord[] {
  return key.mode === 'major' ? MAJOR : MINOR;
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
  const defs = key.mode === 'major' ? MAJOR : MINOR;
  const total = defs.reduce((s, d) => s + d.weight, 0);
  const pool = defs
    .map((d) => ({ ...chordFromScale(d, key), probability: d.weight / total, reason: d.reason }))
    .filter((c) => !current || c.rootPc !== pc(current.rootPc))
    .filter((c) => !opts.exclude?.includes(c.symbol));
  return drawChords(pool, 1, { variety: 0.5, rng: opts.rng ?? Math.random, memory: opts.memory })[0] ?? null;
}
