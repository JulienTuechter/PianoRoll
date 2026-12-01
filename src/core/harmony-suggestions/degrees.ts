/** Vorrat an Akkordklassen und Stufen, aus dem sich Stile und Überraschungsakkorde bedienen. */
import { Interval } from 'tonal';
import type { ChordQuality } from '../chord-detection/chord';
import type { Mode } from '../key-detection/key';

/** Akkordklassen, die als Stufe vorgeschlagen werden können */
export type ChordClass =
  | 'maj'
  | 'min'
  | 'dim'
  | 'aug'
  | 'dom7'
  | 'hdim7'
  | 'dim7'
  | 'maj7'
  | 'min7'
  | 'maj9'
  | 'min9'
  | 'dom9'
  | 'dom13'
  | 'sus2'
  | 'sus4'
  | 'add9'
  | 'power';

export type HarmonicFunction = 'tonic' | 'subdominant' | 'dominant';

export interface ScaleChord {
  numeral: string;
  /** Intervall des Grundtons zur Tonika (tonal-Notation, z. B. "5P") */
  interval: string;
  semitones: number;
  cls: ChordClass;
  fn: HarmonicFunction;
  /** Zwischendominante oder Tritonus-Vertreter: Stufe, zu der sich der Akkord auflöst */
  target?: string;
}

/** Halbtöne über dem Grundton (Grundton zuerst) */
export const CLASS_PCS: Record<ChordClass, readonly number[]> = {
  maj: [0, 4, 7],
  min: [0, 3, 7],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  dom7: [0, 4, 7, 10],
  hdim7: [0, 3, 6, 10],
  dim7: [0, 3, 6, 9],
  maj7: [0, 4, 7, 11],
  min7: [0, 3, 7, 10],
  maj9: [0, 4, 7, 11, 2],
  min9: [0, 3, 7, 10, 2],
  dom9: [0, 4, 7, 10, 2],
  // Quinte fehlt: sie trägt nichts bei und macht den Akkord ungreifbar
  dom13: [0, 4, 10, 2, 9],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  add9: [0, 4, 7, 2],
  power: [0, 7],
};

export const CLASS_SUFFIX: Record<ChordClass, string> = {
  maj: '',
  min: 'm',
  dim: '°',
  aug: '+',
  dom7: '7',
  hdim7: 'm7♭5',
  dim7: '°7',
  maj7: 'maj7',
  min7: 'm7',
  maj9: 'maj9',
  min9: 'm9',
  dom9: '9',
  dom13: '13',
  sus2: 'sus2',
  sus4: 'sus4',
  add9: 'add9',
  power: '5',
};

/** Welche erkannte Qualität einer Klasse entspricht (Umkehrung der Stufensuche) */
export const CLASS_QUALITY: Record<ChordClass, ChordQuality> = {
  maj: 'maj',
  min: 'min',
  dim: 'dim',
  aug: 'aug',
  dom7: 'dom7',
  hdim7: 'hdim7',
  dim7: 'dim7',
  maj7: 'maj7',
  min7: 'min7',
  maj9: 'maj7',
  min9: 'min7',
  dom9: 'dom7',
  dom13: 'dom7',
  sus2: 'sus2',
  sus4: 'sus4',
  add9: 'maj',
  power: 'power',
};

/** Erkannte Akkordqualität → Klassen für die Stufensuche, die passendste zuerst. */
const COMPATIBLE: Record<ChordQuality, readonly ChordClass[]> = {
  maj: ['maj', 'add9', 'maj7', 'maj9', 'dom7', 'dom9', 'dom13', 'power', 'sus4', 'sus2'],
  maj7: ['maj7', 'maj9', 'maj', 'add9', 'dom7', 'power'],
  maj6: ['maj', 'maj7', 'add9', 'dom7', 'power'],
  sus2: ['sus2', 'sus4', 'maj', 'add9', 'maj7', 'dom7', 'power'],
  sus4: ['sus4', 'sus2', 'maj', 'add9', 'maj7', 'dom7', 'power'],
  dom7: ['dom7', 'dom9', 'dom13', 'maj', 'power'],
  min: ['min', 'min7', 'min9', 'power'],
  min7: ['min7', 'min9', 'min', 'power'],
  min6: ['min', 'min7', 'min9', 'power'],
  dim: ['dim', 'dim7', 'hdim7'],
  hdim7: ['hdim7', 'dim', 'dim7'],
  dim7: ['dim7', 'dim'],
  aug: ['aug', 'maj'],
  power: ['power', 'maj', 'maj7', 'min', 'min7', 'dom7', 'sus4', 'sus2', 'add9', 'maj9', 'min9', 'dom9'],
  other: [],
};

export function compatibleClasses(q: ChordQuality): readonly ChordClass[] {
  return COMPATIBLE[q];
}

type Def = [numeral: string, interval: string, cls: ChordClass, fn: HarmonicFunction, target?: string];

const T = 'tonic';
const S = 'subdominant';
const D = 'dominant';

const MAJOR_DEFS: Def[] = [
  ['I', '1P', 'maj', T],
  ['Imaj7', '1P', 'maj7', T],
  ['Imaj9', '1P', 'maj9', T],
  ['Iadd9', '1P', 'add9', T],
  ['Isus4', '1P', 'sus4', T],
  ['I7', '1P', 'dom7', T],
  ['I5', '1P', 'power', T],
  ['ii', '2M', 'min', S],
  ['ii7', '2M', 'min7', S],
  ['ii9', '2M', 'min9', S],
  ['iii', '3M', 'min', T],
  ['iii7', '3M', 'min7', T],
  ['IV', '4P', 'maj', S],
  ['IVmaj7', '4P', 'maj7', S],
  ['IVadd9', '4P', 'add9', S],
  ['IV7', '4P', 'dom7', S],
  ['IV9', '4P', 'dom9', S],
  ['IV5', '4P', 'power', S],
  ['iv', '4P', 'min', S],
  ['iv7', '4P', 'min7', S],
  ['♯iv°7', '4A', 'dim7', S],
  ['V', '5P', 'maj', D],
  ['V7', '5P', 'dom7', D],
  ['V9', '5P', 'dom9', D],
  ['V13', '5P', 'dom13', D],
  ['Vsus4', '5P', 'sus4', D],
  ['V5', '5P', 'power', D],
  ['v', '5P', 'min', D],
  ['vi', '6M', 'min', T],
  ['vi7', '6M', 'min7', T],
  ['vi9', '6M', 'min9', T],
  ['vi5', '6M', 'power', T],
  ['vii°', '7M', 'dim', D],
  ['viiø7', '7M', 'hdim7', D],
  // Tauschakkorde aus der gleichnamigen Molltonart
  ['♭III', '3m', 'maj', T],
  ['♭III5', '3m', 'power', T],
  ['♭VI', '6m', 'maj', S],
  ['♭VI5', '6m', 'power', S],
  ['♭VII', '7m', 'maj', S],
  ['♭VIImaj7', '7m', 'maj7', S],
  ['♭VII7', '7m', 'dom7', S],
  ['♭VII5', '7m', 'power', S],
  // Zwischendominanten und Tritonus-Substitution
  ['V7/ii', '6M', 'dom7', D, 'ii'],
  ['V7/iii', '7M', 'dom7', D, 'iii'],
  ['V7/IV', '1P', 'dom7', D, 'IV'],
  ['V7/V', '2M', 'dom7', D, 'V'],
  ['V7/vi', '3M', 'dom7', D, 'vi'],
  ['♭II7', '2m', 'dom7', D, 'I'],
];

const MINOR_DEFS: Def[] = [
  ['i', '1P', 'min', T],
  ['i7', '1P', 'min7', T],
  ['i9', '1P', 'min9', T],
  ['isus2', '1P', 'sus2', T],
  ['i5', '1P', 'power', T],
  ['I', '1P', 'maj', T],
  ['♭II', '2m', 'maj', S],
  ['ii', '2M', 'min', S],
  ['ii°', '2M', 'dim', S],
  ['iiø7', '2M', 'hdim7', S],
  ['III', '3m', 'maj', T],
  ['IIImaj7', '3m', 'maj7', T],
  ['IIIadd9', '3m', 'add9', T],
  ['III5', '3m', 'power', T],
  ['iv', '4P', 'min', S],
  ['iv7', '4P', 'min7', S],
  ['iv9', '4P', 'min9', S],
  ['iv5', '4P', 'power', S],
  ['IV', '4P', 'maj', S],
  ['v', '5P', 'min', D],
  ['v7', '5P', 'min7', D],
  ['v5', '5P', 'power', D],
  ['V', '5P', 'maj', D],
  ['V7', '5P', 'dom7', D],
  ['V9', '5P', 'dom9', D],
  ['VI', '6m', 'maj', S],
  ['VImaj7', '6m', 'maj7', S],
  ['VIadd9', '6m', 'add9', S],
  ['VI7', '6m', 'dom7', S],
  ['VI5', '6m', 'power', S],
  ['VII', '7m', 'maj', D],
  ['VII7', '7m', 'dom7', D],
  ['VIIsus4', '7m', 'sus4', D],
  ['VII5', '7m', 'power', D],
  ['vii°7', '7M', 'dim7', D],
  ['V7/iv', '1P', 'dom7', D, 'iv'],
  ['V7/V', '2M', 'dom7', D, 'V'],
  ['V7/VI', '3m', 'dom7', D, 'VI'],
  ['♭II7', '2m', 'dom7', D, 'i'],
];

const build = (defs: Def[]): ScaleChord[] =>
  defs.map(([numeral, interval, cls, fn, target]) => ({
    numeral,
    interval,
    semitones: Interval.semitones(interval),
    cls,
    fn,
    ...(target ? { target } : {}),
  }));

/** Alle bekannten Stufen je Tongeschlecht */
export const DEGREES: Record<Mode, readonly ScaleChord[]> = {
  major: build(MAJOR_DEFS),
  minor: build(MINOR_DEFS),
};

const index: Record<Mode, Map<string, ScaleChord>> = {
  major: new Map(DEGREES.major.map((d) => [d.numeral, d])),
  minor: new Map(DEGREES.minor.map((d) => [d.numeral, d])),
};

export function degree(mode: Mode, numeral: string): ScaleChord | undefined {
  return index[mode].get(numeral);
}
