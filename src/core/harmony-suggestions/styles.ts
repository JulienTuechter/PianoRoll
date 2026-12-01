/**
 * Stile als Daten: Übergangsgewichte, erlaubte Akkordklassen, typische Progressionen und das bevorzugte Voicing.
 * Ein neuer Stil ist nur ein weiterer Eintrag in STYLES; die Logik steht in harmony.ts.
 */
import { pc, type Mode, type MusicalKey } from '../key-detection/key';
import { degree, type ChordClass, type ScaleChord } from './degrees';
import { MAJOR, MAJOR_TRANSITIONS, MINOR, MINOR_TRANSITIONS, type TransitionTable } from './harmony';

export const STYLE_IDS = ['pop', 'rock', 'blues', 'jazz', 'classical', 'lofi'] as const;
export type StyleId = (typeof STYLE_IDS)[number];

/** Welche zwei Töne tragen den Akkord? (reduziertes Voicing) */
export type LightShape =
  /** Grundton + Quinte */
  | 'root5'
  /** Grundton + Terz */
  | 'root3'
  /** Terz + Septime (Leittöne) */
  | 'guide';

export interface Style {
  id: StyleId;
  classes: readonly ChordClass[];
  transitions: Record<Mode, TransitionTable>;
  /** Typische Progressionen (Stufen, zyklisch gelesen) */
  progressions: Record<Mode, readonly (readonly string[])[]>;
  /** Wie stark eine begonnene Progression ihren nächsten Akkord bevorzugt (Anteil der Zeilensumme) */
  patternBoost: number;
  /** Bei Abwechslung 0 exakt die ursprüngliche Logik: leiterfremde Dominanten lösen sich dann nicht gezielt auf */
  legacy?: boolean;
  /** Akkordklassen, bei denen in „Auto“ zwei Töne reichen, und welche das sind */
  light: Partial<Record<ChordClass, LightShape>>;
  /** Alle Stufen, die in den Übergangstabellen vorkommen */
  degrees: Record<Mode, readonly ScaleChord[]>;
}

function collect(mode: Mode, table: TransitionTable): ScaleChord[] {
  const names = new Set<string>();
  for (const [from, row] of Object.entries(table)) {
    if (from !== 'start') names.add(from);
    for (const to of Object.keys(row)) names.add(to);
  }
  return [...names].map((n) => {
    const d = degree(mode, n);
    if (!d) throw new Error(`Unbekannte Stufe ${n} (${mode})`);
    return d;
  });
}

function style(def: Omit<Style, 'degrees'>): Style {
  return {
    ...def,
    degrees: {
      major: collect('major', def.transitions.major),
      minor: collect('minor', def.transitions.minor),
    },
  };
}

const POP = style({
  id: 'pop',
  classes: ['maj', 'min', 'sus2', 'sus4', 'add9'],
  transitions: {
    major: {
      start: { I: 28, vi: 18, IV: 16, V: 14, Iadd9: 8, ii: 6, Vsus4: 4 },
      I: { V: 28, IV: 22, vi: 22, IVadd9: 8, Vsus4: 6, ii: 6, iii: 6, Isus4: 3 },
      Iadd9: { V: 26, vi: 22, IV: 18, IVadd9: 12, Vsus4: 8, ii: 6 },
      Isus4: { I: 50, V: 16, IV: 14, vi: 12 },
      ii: { V: 30, IV: 20, I: 14, Vsus4: 12, vi: 12 },
      iii: { IV: 38, vi: 34, I: 10, IVadd9: 10 },
      IV: { I: 30, V: 28, vi: 12, Vsus4: 8, Iadd9: 8, ii: 6, iv: 4 },
      IVadd9: { I: 26, V: 26, Iadd9: 12, Vsus4: 12, vi: 12, iii: 4 },
      iv: { I: 60, V: 14, Iadd9: 12, vi: 6 },
      V: { vi: 34, I: 28, IV: 24, Iadd9: 6, IVadd9: 6, ii: 4 },
      Vsus4: { V: 40, I: 28, vi: 14, IV: 10 },
      vi: { IV: 38, V: 18, I: 12, IVadd9: 10, ii: 8, iii: 6, Vsus4: 6 },
    },
    minor: {
      start: { i: 34, VI: 18, III: 14, VII: 14, iv: 10 },
      i: { VI: 34, VII: 18, III: 14, iv: 14, v: 8, VIadd9: 6, isus2: 3 },
      isus2: { i: 40, VI: 20, VII: 16, iv: 10 },
      III: { VII: 34, VI: 18, iv: 14, i: 14, v: 8, VIIsus4: 6 },
      IIIadd9: { VII: 34, VI: 18, i: 16, iv: 14 },
      iv: { i: 24, VII: 22, VI: 18, v: 10, V: 10, III: 8 },
      v: { VI: 30, i: 26, iv: 18, III: 10 },
      V: { i: 62, VI: 22, iv: 8 },
      VI: { III: 30, VII: 30, i: 12, iv: 10, IIIadd9: 8, VIIsus4: 6 },
      VIadd9: { III: 28, VII: 28, IIIadd9: 14, i: 12, iv: 8 },
      VII: { i: 32, VI: 26, III: 16, iv: 14, VIadd9: 6 },
      VIIsus4: { VII: 40, i: 20, III: 16, VI: 12 },
    },
  },
  progressions: {
    major: [
      ['I', 'V', 'vi', 'IV'],
      ['vi', 'IV', 'I', 'V'],
      ['I', 'vi', 'IV', 'V'],
      ['I', 'IV', 'vi', 'V'],
      ['I', 'iii', 'IV', 'V'],
      ['IV', 'V', 'iii', 'vi'],
    ],
    minor: [
      ['i', 'VI', 'III', 'VII'],
      ['i', 'VII', 'VI', 'VII'],
      ['i', 'iv', 'VI', 'V'],
    ],
  },
  patternBoost: 0.35,
  // Quinten-Gerüst: die Sekunde/Quarte lässt die Melodie spielen
  light: { sus2: 'root5', sus4: 'root5' },
});

const ROCK = style({
  id: 'rock',
  classes: ['power', 'maj'],
  transitions: {
    major: {
      start: { I5: 26, I: 14, IV5: 12, V5: 12, '♭VII5': 12, vi5: 8, '♭III5': 6 },
      I5: { IV5: 24, '♭VII5': 24, V5: 18, '♭III5': 12, vi5: 8, '♭VI5': 6, '♭VII': 5, IV: 4 },
      I: { '♭VII': 26, IV: 24, V: 18, '♭III': 8, IV5: 8, '♭VII5': 6, vi5: 6 },
      IV5: { I5: 34, V5: 20, '♭VII5': 14, '♭III5': 8, vi5: 6, '♭VI5': 5 },
      IV: { I: 38, V: 18, '♭VII': 12, I5: 10, '♭III': 6 },
      V5: { I5: 34, IV5: 28, vi5: 10, '♭VII5': 8, '♭III5': 4 },
      V: { I: 34, IV: 26, vi5: 10, '♭VII': 8, I5: 8 },
      '♭VII5': { IV5: 38, I5: 28, '♭III5': 8, V5: 8, '♭VI5': 8 },
      '♭VII': { IV: 40, I: 28, IV5: 8, '♭III': 6, V: 6 },
      '♭III5': { IV5: 30, '♭VII5': 20, I5: 20, '♭VI5': 10 },
      '♭III': { IV: 32, I: 22, '♭VII': 20, '♭VII5': 8 },
      '♭VI5': { '♭VII5': 44, I5: 16, '♭III5': 12, IV5: 8 },
      vi5: { IV5: 34, V5: 22, I5: 12, '♭VII5': 10 },
    },
    minor: {
      start: { i5: 34, VII5: 16, VI5: 14, iv5: 12, III5: 10 },
      i5: { VII5: 24, VI5: 20, III5: 18, iv5: 18, v5: 12, IV: 4 },
      III5: { VII5: 24, iv5: 22, i5: 22, VI5: 14 },
      iv5: { i5: 28, VII5: 16, VI5: 16, v5: 14, III5: 12 },
      IV: { i5: 44, VII5: 20, III5: 10, VI5: 8 },
      v5: { i5: 30, iv5: 24, VI5: 20, VII5: 10 },
      VI5: { VII5: 40, i5: 18, III5: 16, iv5: 8 },
      VII5: { i5: 32, VI5: 22, III5: 16, iv5: 16 },
    },
  },
  progressions: {
    major: [
      ['I', '♭VII', 'IV'],
      ['I5', '♭VII5', 'IV5'],
      ['I5', 'IV5', 'V5'],
      ['I5', '♭III5', 'IV5'],
      ['♭VI5', '♭VII5', 'I5'],
    ],
    minor: [
      ['i5', 'VII5', 'VI5'],
      ['i5', 'VI5', 'III5', 'VII5'],
      ['i5', 'III5', 'iv5'],
    ],
  },
  patternBoost: 0.35,
  light: { power: 'root5' },
});

const BLUES = style({
  id: 'blues',
  classes: ['dom7', 'dom9', 'min7', 'dim7', 'hdim7'],
  transitions: {
    major: {
      start: { I7: 50, IV7: 20, V7: 14, ii7: 6, vi7: 4 },
      I7: { IV7: 48, V7: 26, IV9: 7, vi7: 7, ii7: 6 },
      ii7: { V7: 56, V9: 16, IV7: 8, I7: 8 },
      IV7: { I7: 52, V7: 18, '♯iv°7': 10, '♭VII7': 6, ii7: 4 },
      IV9: { I7: 54, V7: 18, '♯iv°7': 10, '♭VII7': 6 },
      '♯iv°7': { I7: 70, V7: 12, vi7: 6, IV7: 4 },
      V7: { IV7: 44, I7: 40, IV9: 6, vi7: 4 },
      V9: { I7: 48, IV7: 32, IV9: 6, vi7: 4 },
      vi7: { ii7: 48, IV7: 18, V7: 14, I7: 8 },
      '♭VII7': { I7: 40, IV7: 24, V7: 16, vi7: 4 },
    },
    minor: {
      start: { i7: 48, iv7: 22, V7: 14, VI7: 6, v7: 4 },
      i7: { iv7: 46, V7: 18, VI7: 12, v7: 6, iiø7: 6 },
      iiø7: { V7: 70, i7: 10, iv7: 6, VI7: 4 },
      iv7: { i7: 52, V7: 16, VI7: 10, iiø7: 4 },
      v7: { i7: 44, iv7: 34, VI7: 8, iiø7: 4 },
      V7: { i7: 54, iv7: 28, VI7: 6, iiø7: 2 },
      VI7: { V7: 60, i7: 14, iv7: 10, iiø7: 4 },
    },
  },
  progressions: {
    major: [
      ['I7', 'IV7', 'I7', 'V7'],
      ['V7', 'IV7', 'I7'],
      ['IV7', '♯iv°7', 'I7'],
      ['ii7', 'V7', 'I7'],
    ],
    minor: [
      ['i7', 'iv7', 'i7'],
      ['VI7', 'V7', 'i7'],
      ['iiø7', 'V7', 'i7'],
    ],
  },
  patternBoost: 0.3,
  // Comping: Dominantakkorde als Grundton + Quinte (Boogie), Mollakkorde brauchen die Terz
  light: { dom7: 'root5', min7: 'root3' },
});

const JAZZ = style({
  id: 'jazz',
  classes: ['maj7', 'min7', 'dom7', 'hdim7', 'maj9', 'min9', 'dom9', 'dom13'],
  transitions: {
    major: {
      start: { Imaj7: 34, ii7: 28, vi7: 12, IVmaj7: 8, iii7: 6, V7: 6 },
      Imaj7: { ii7: 26, vi7: 24, IVmaj7: 14, 'V7/ii': 12, iii7: 8, 'V7/IV': 6, V7: 5, 'V7/V': 4 },
      Imaj9: { ii7: 26, vi7: 24, IVmaj7: 14, 'V7/ii': 12, ii9: 8, iii7: 8 },
      ii7: { V7: 52, '♭II7': 12, V9: 10, V13: 10, iii7: 4, viiø7: 3 },
      ii9: { V7: 36, V13: 34, V9: 10, '♭II7': 10 },
      iii7: { vi7: 38, 'V7/ii': 28, IVmaj7: 12, ii7: 8 },
      IVmaj7: { V7: 22, iii7: 18, Imaj7: 16, ii7: 14, iv7: 10, viiø7: 6, V13: 6, 'V7/iii': 3 },
      iv7: { '♭VII7': 38, Imaj7: 36, V7: 8, iii7: 6 },
      V7: { Imaj7: 52, vi7: 14, iii7: 10, Imaj9: 10, IVmaj7: 3 },
      V9: { Imaj7: 46, Imaj9: 18, vi7: 14, iii7: 10 },
      V13: { Imaj7: 42, Imaj9: 24, vi7: 14, iii7: 8 },
      vi7: { ii7: 52, 'V7/V': 12, ii9: 8, IVmaj7: 8, iii7: 4, V7: 4 },
      viiø7: { 'V7/vi': 62, Imaj7: 12, iii7: 8, vi7: 4 },
      '♭VII7': { Imaj7: 64, vi7: 12, iii7: 8, IVmaj7: 4 },
      'V7/ii': { ii7: 76, ii9: 10, 'V7/V': 8, '♭II7': 2 },
      'V7/iii': { iii7: 80, IVmaj7: 6, Imaj7: 4, vi7: 4 },
      'V7/IV': { IVmaj7: 80, iv7: 8, ii7: 4, viiø7: 2 },
      'V7/V': { V7: 46, ii7: 34, V13: 8, '♭II7': 4 },
      'V7/vi': { vi7: 78, IVmaj7: 10, ii7: 4, Imaj7: 3 },
      '♭II7': { Imaj7: 70, Imaj9: 16, iii7: 4, vi7: 4 },
    },
    minor: {
      start: { i7: 38, iiø7: 30, iv7: 10, VImaj7: 8, V7: 6 },
      i7: { iiø7: 32, iv7: 18, VImaj7: 16, 'V7/iv': 10, IIImaj7: 6, V7: 6 },
      i9: { iiø7: 36, iv7: 20, VImaj7: 18, 'V7/iv': 8, V7: 6 },
      iiø7: { V7: 72, '♭II7': 14, V9: 5, i7: 3 },
      IIImaj7: { VImaj7: 46, iiø7: 16, iv7: 14, i7: 8 },
      iv7: { VII7: 30, V7: 20, i7: 18, iiø7: 16 },
      V7: { i7: 66, VImaj7: 14, i9: 8, iv7: 3 },
      V9: { i7: 62, i9: 16, VImaj7: 12, iv7: 3 },
      VImaj7: { iiø7: 54, V7: 14, '♭II7': 8, iv7: 8, 'V7/V': 8 },
      VII7: { IIImaj7: 68, i7: 16, VImaj7: 6, iiø7: 4 },
      'V7/iv': { iv7: 84, VII7: 4, iiø7: 4, VImaj7: 2 },
      'V7/V': { V7: 80, '♭II7': 6, iiø7: 4, i7: 2 },
      '♭II7': { i7: 72, i9: 14, VImaj7: 5, iv7: 2 },
    },
  },
  progressions: {
    major: [
      ['ii7', 'V7', 'Imaj7'],
      // Turnaround
      ['Imaj7', 'vi7', 'ii7', 'V7'],
      ['Imaj7', 'V7/ii', 'ii7', 'V7'],
      ['iii7', 'vi7', 'ii7', 'V7'],
      ['ii7', '♭II7', 'Imaj7'],
      ['IVmaj7', 'iv7', '♭VII7', 'Imaj7'],
    ],
    minor: [
      ['iiø7', 'V7', 'i7'],
      ['i7', 'VImaj7', 'iiø7', 'V7'],
      ['iv7', 'VII7', 'IIImaj7', 'VImaj7'],
    ],
  },
  patternBoost: 0.4,
  light: {
    maj7: 'guide',
    min7: 'guide',
    dom7: 'guide',
    hdim7: 'guide',
  },
});

/** Die bisherige Funktionsharmonik, unverändert */
const CLASSICAL: Style = {
  id: 'classical',
  classes: ['maj', 'min', 'dim', 'dom7', 'dim7'],
  transitions: { major: MAJOR_TRANSITIONS, minor: MINOR_TRANSITIONS },
  progressions: {
    major: [
      ['I', 'IV', 'V', 'I'],
      ['I', 'vi', 'ii', 'V'],
      ['ii', 'V7', 'I'],
    ],
    minor: [
      ['i', 'iv', 'V', 'i'],
      ['i', 'VI', 'ii°', 'V'],
    ],
  },
  // Die Übergangstabelle bildet die Kadenzen bereits ab; kein Aufschlag, damit die Reihenfolge wie bisher bleibt
  patternBoost: 0,
  legacy: true,
  light: {},
  degrees: { major: MAJOR, minor: MINOR },
};

const LOFI = style({
  id: 'lofi',
  classes: ['maj7', 'min7', 'min9', 'dom7', 'dom9', 'hdim7'],
  transitions: {
    major: {
      start: { Imaj7: 24, IVmaj7: 24, ii7: 16, vi7: 16, iii7: 8 },
      Imaj7: { IVmaj7: 26, vi7: 20, iii7: 14, ii7: 14, vi9: 6, ii9: 6, '♭VIImaj7': 4 },
      ii7: { V9: 26, iii7: 18, V7: 12, Imaj7: 12, IVmaj7: 10, vi7: 6 },
      ii9: { V9: 30, iii7: 16, V7: 12, Imaj7: 12 },
      iii7: { vi7: 36, IVmaj7: 18, vi9: 12, ii7: 12 },
      IVmaj7: { iii7: 34, Imaj7: 16, V7: 12, ii7: 10, iv7: 10, vi7: 8, '♭VIImaj7': 5 },
      iv7: { Imaj7: 44, iii7: 18, '♭VIImaj7': 14, vi7: 6 },
      V7: { Imaj7: 40, vi7: 24, iii7: 12, IVmaj7: 8 },
      V9: { Imaj7: 38, vi7: 22, iii7: 14, vi9: 8 },
      vi7: { ii7: 34, IVmaj7: 20, ii9: 12, V9: 8, iii7: 8 },
      vi9: { ii9: 28, ii7: 24, IVmaj7: 20, iii7: 8 },
      '♭VIImaj7': { IVmaj7: 34, Imaj7: 28, vi7: 12, iii7: 6 },
    },
    minor: {
      start: { i9: 24, i7: 18, VImaj7: 18, iv7: 16, iv9: 6 },
      i7: { iv7: 28, VImaj7: 24, v7: 12, iv9: 10, VII7: 8, IIImaj7: 6 },
      i9: { iv9: 24, VImaj7: 24, iv7: 14, v7: 12, VII7: 8 },
      iiø7: { V7: 58, v7: 16, i7: 10, VII7: 4 },
      IIImaj7: { VImaj7: 46, iv7: 16, i7: 10, v7: 6 },
      iv7: { VII7: 34, v7: 16, i7: 16, VImaj7: 8, IIImaj7: 8 },
      iv9: { VII7: 36, v7: 14, i9: 16, VImaj7: 8 },
      v7: { i7: 32, VImaj7: 20, iv7: 16, i9: 14 },
      V7: { i9: 34, i7: 32, VImaj7: 14, iv7: 4 },
      VImaj7: { v7: 26, iiø7: 20, i7: 16, VII7: 14, iv7: 8 },
      VII7: { IIImaj7: 46, i7: 16, VImaj7: 14, iv7: 6 },
    },
  },
  progressions: {
    major: [
      // Quartfall-Ketten
      ['iii7', 'vi7', 'ii7', 'V9', 'Imaj7', 'IVmaj7'],
      ['IVmaj7', 'iii7', 'vi7', 'ii7'],
      ['ii9', 'V9', 'Imaj7', 'vi9'],
    ],
    minor: [
      ['i7', 'iv7', 'VII7', 'IIImaj7', 'VImaj7', 'iiø7', 'V7'],
      ['i9', 'iv9', 'VII7', 'IIImaj7'],
      ['VImaj7', 'v7', 'i7'],
    ],
  },
  patternBoost: 0.35,
  light: {},
});

export const STYLES: Record<StyleId, Style> = {
  pop: POP,
  rock: ROCK,
  blues: BLUES,
  jazz: JAZZ,
  classical: CLASSICAL,
  lofi: LOFI,
};

export function isStyleId(v: unknown): v is StyleId {
  return typeof v === 'string' && (STYLE_IDS as readonly string[]).includes(v);
}

/** Die zwölf Takte des Blues-Schemas (ein Akkord je Takt) */
export const BLUES_12: Record<Mode, readonly string[]> = {
  major: ['I7', 'I7', 'I7', 'I7', 'IV7', 'IV7', 'I7', 'I7', 'V7', 'IV7', 'I7', 'V7'],
  minor: ['i7', 'i7', 'i7', 'i7', 'iv7', 'iv7', 'i7', 'i7', 'VI7', 'V7', 'i7', 'V7'],
};

/** Stufe, die im 12-Takt-Schema an Position `bar` (0..11) erwartet wird. */
export function bluesDegree(bar: number, mode: Mode): ScaleChord {
  return degree(mode, BLUES_12[mode][pc(bar)]!)!;
}

/** Nächste Position im Schema: rückt vor, wenn der gespielte Grundton zum erwarteten Takt passt. */
export function advanceBlues(bar: number, playedRootPc: number, key: MusicalKey): number {
  const expected = pc(key.tonicPc + bluesDegree(bar, key.mode).semitones);
  return expected === pc(playedRootPc) ? pc(bar + 1) : bar;
}

export const VOICING_PREFS = ['auto', 'full', 'light'] as const;
export type VoicingPref = (typeof VOICING_PREFS)[number];

/** Zwei Töne je Klasse, wenn „Reduziert“ eingestellt ist und der Stil nichts anderes vorgibt */
const DEFAULT_LIGHT: Record<ChordClass, LightShape> = {
  maj: 'root3',
  min: 'root3',
  dim: 'root3',
  aug: 'root3',
  add9: 'root3',
  dom7: 'guide',
  hdim7: 'guide',
  dim7: 'guide',
  maj7: 'guide',
  min7: 'guide',
  maj9: 'guide',
  min9: 'guide',
  dom9: 'guide',
  dom13: 'guide',
  sus2: 'root5',
  sus4: 'root5',
  power: 'root5',
};

/** Reduziertes Voicing für einen Akkord des Stils, oder null für das volle. */
export function lightShapeFor(style: Style, cls: ChordClass, pref: VoicingPref): LightShape | null {
  if (pref === 'full') return null;
  return style.light[cls] ?? (pref === 'light' ? DEFAULT_LIGHT[cls] : null);
}

/**
 * Grundtöne, auf denen im Stil ein Dominantseptakkord zu Hause ist (V7, im Blues auch I7 und IV7).
 * Zwischendominanten und Tritonus-Vertreter zählen nicht, sonst wäre jeder Tritonus mehrdeutig.
 */
export function dominantRoots(style: Style, key: MusicalKey): number[] {
  const own = style.degrees[key.mode].filter((d) => d.cls === 'dom7' && !d.target);
  const candidates = own.map((d) => pc(key.tonicPc + d.semitones));
  return [...new Set([pc(key.tonicPc + 7), ...candidates])];
}
