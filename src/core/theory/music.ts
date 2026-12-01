/** Theorie-Fakten für Lektionen und Quintenzirkel. Rechnet mit tonal; hier stehen nur Auswahl und Aufbereitung. */
import { Chord, Interval, Key, Note, Scale } from 'tonal';
import { degree, type ChordClass, type HarmonicFunction } from '../harmony-suggestions/degrees';
import { chordFromScale, voiceChord } from '../harmony-suggestions/harmony';
import { keyTonicName, parseKey, pc, type MusicalKey } from '../key-detection/key';

/** Text in beiden Sprachen. Lektionen sind Daten, ihre Texte stehen deshalb direkt bei ihnen. */
export interface LocalText {
  de: string;
  en: string;
}

/** „Bb“ → „B♭“ */
export function pretty(name: string): string {
  return name.replace(/b/g, '♭').replace(/#/g, '♯');
}

export function keyText(k: MusicalKey): LocalText {
  const n = pretty(keyTonicName(k));
  return k.mode === 'major'
    ? { de: `${n}-Dur`, en: `${n} major` }
    : { de: `${n.toLowerCase()}-Moll`, en: `${n} minor` };
}

export function key(name: string): MusicalKey {
  const minor = name.endsWith('m');
  const k = parseKey(minor ? name.slice(0, -1) : name, minor ? 'minor' : 'major');
  if (!k) throw new Error(`Unbekannte Tonart ${name}`);
  return k;
}

const chroma = (name: string): number => Note.chroma(name) ?? 0;

// ── Tonarten ──────────────────────────────────────────────────────────

/** Zwölf Positionen im Uhrzeigersinn ab C, je eine Dur- und die parallele Molltonart */
export const CIRCLE: readonly { major: MusicalKey; minor: MusicalKey }[] = Array.from(
  { length: 12 },
  (_, i) => ({
    major: { tonicPc: pc(i * 7), mode: 'major' },
    minor: { tonicPc: pc(i * 7 + 9), mode: 'minor' },
  }),
);

export function circleIndex(k: MusicalKey): number {
  return CIRCLE.findIndex((c) => c[k.mode].tonicPc === pc(k.tonicPc));
}

/** Beschriftung auf dem Kreis; unten treffen sich Kreuz- und b-Tonarten (F♯/G♭, d♯/e♭) */
export function circleLabel(k: MusicalKey): string {
  if (circleIndex(k) === 6) return k.mode === 'major' ? 'F♯/G♭' : 'd♯/e♭';
  const n = pretty(keyTonicName(k));
  return k.mode === 'major' ? n : n.toLowerCase();
}

export function relativeKey(k: MusicalKey): MusicalKey {
  return k.mode === 'major'
    ? { tonicPc: pc(k.tonicPc + 9), mode: 'minor' }
    : { tonicPc: pc(k.tonicPc + 3), mode: 'major' };
}

export interface DegreeChord {
  numeral: string;
  symbol: string;
  fn: HarmonicFunction;
  pcs: number[];
  rootPc: number;
}

export interface KeyFacts {
  key: MusicalKey;
  tonic: string;
  /** > 0 Kreuze, < 0 Bs */
  signature: number;
  /** Vorzeichen in der Reihenfolge, in der sie notiert werden */
  accidentals: string[];
  relative: MusicalKey;
  /** Name der Paralleltonart, passend zu den Vorzeichen (ges-Moll hat Ges, nicht Fis) */
  relativeName: string;
  dominant: MusicalKey;
  subdominant: MusicalKey;
  /** Tonleiter (Moll: natürlich) */
  scale: string[];
  degrees: DegreeChord[];
}

const FIFTHS = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];

export function keyFacts(k: MusicalKey): KeyFacts {
  const tonic = keyTonicName(k);
  const major = k.mode === 'major' ? Key.majorKey(tonic) : null;
  const minor = k.mode === 'minor' ? Key.minorKey(tonic) : null;
  const signature = major?.alteration ?? minor?.alteration ?? 0;
  const scale = [...(major?.scale ?? minor?.natural.scale ?? [])];
  const altered = scale.filter((n) => Note.accidentals(n) !== '');
  const order = signature < 0 ? [...FIFTHS].reverse() : FIFTHS;
  const same = (d: number): MusicalKey => ({ tonicPc: pc(k.tonicPc + d), mode: k.mode });
  return {
    key: k,
    tonic,
    signature,
    accidentals: altered.sort((a, b) => order.indexOf(a[0]!) - order.indexOf(b[0]!)),
    relative: relativeKey(k),
    relativeName: major?.minorRelative ?? minor?.relativeMajor ?? '',
    dominant: same(7),
    subdominant: same(5),
    scale,
    degrees: degreeChords(k),
  };
}

const MAJOR_NUMERALS = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'];
const MINOR_NUMERALS = ['i', 'ii°', 'III', 'iv', 'V', 'VI', 'VII'];

/**
 * Die sieben Stufendreiklänge mit Funktion. Moll: natürliche Leiter, die fünfte Stufe als Dur-Dominante
 * (harmonisch Moll), wie in der Kadenz üblich.
 */
export function degreeChords(k: MusicalKey): DegreeChord[] {
  return (k.mode === 'major' ? MAJOR_NUMERALS : MINOR_NUMERALS).map((numeral) => chordFor(k, numeral));
}

export function chordFor(k: MusicalKey, numeral: string): DegreeChord {
  const d = degree(k.mode, numeral);
  if (!d) throw new Error(`Unbekannte Stufe ${numeral}`);
  const c = chordFromScale(d, k);
  return { numeral, symbol: c.symbol, fn: c.fn, pcs: c.pcs, rootPc: c.rootPc };
}

// ── Tonleitern, Intervalle, Akkorde ───────────────────────────────────

/** Skalen, die in Lektionen vorkommen: tonal-Name → Anzeigename */
export const SCALES = {
  major: { de: 'Dur (ionisch)', en: 'Major (Ionian)' },
  'natural minor': { de: 'Natürliches Moll (äolisch)', en: 'Natural minor (Aeolian)' },
  'harmonic minor': { de: 'Harmonisches Moll', en: 'Harmonic minor' },
  'melodic minor': { de: 'Melodisches Moll (aufwärts)', en: 'Melodic minor (ascending)' },
  dorian: { de: 'Dorisch', en: 'Dorian' },
  phrygian: { de: 'Phrygisch', en: 'Phrygian' },
  lydian: { de: 'Lydisch', en: 'Lydian' },
  mixolydian: { de: 'Mixolydisch', en: 'Mixolydian' },
  locrian: { de: 'Lokrisch', en: 'Locrian' },
  'major pentatonic': { de: 'Dur-Pentatonik', en: 'Major pentatonic' },
  'minor pentatonic': { de: 'Moll-Pentatonik', en: 'Minor pentatonic' },
  blues: { de: 'Blues-Tonleiter', en: 'Blues scale' },
} as const satisfies Record<string, LocalText>;
export type ScaleType = keyof typeof SCALES;

export function scaleNotes(tonic: string, type: ScaleType): string[] {
  return Scale.get(`${tonic} ${type === 'natural minor' ? 'minor' : type}`).notes;
}

export function scaleTypePcs(tonic: string, type: ScaleType): number[] {
  return scaleNotes(tonic, type).map(chroma);
}

/** Aufsteigende Tonleiter ab der Mittellage, mit Oktave am Ende */
export function scaleMidis(tonic: string, type: ScaleType): number[] {
  const pcs = scaleTypePcs(tonic, type);
  const start = rootMidi(pcs[0] ?? 0);
  return [...pcs.map((p) => start + pc(p - (pcs[0] ?? 0))), start + 12];
}

/** Grundton nahe dem mittleren C (F#3 bis F4) */
export function rootMidi(rootPc: number): number {
  return pc(rootPc) > 5 ? 48 + pc(rootPc) : 60 + pc(rootPc);
}

export const INTERVALS = [
  { id: '1P', de: 'Prime', en: 'Unison' },
  { id: '2m', de: 'Kleine Sekunde', en: 'Minor second' },
  { id: '2M', de: 'Große Sekunde', en: 'Major second' },
  { id: '3m', de: 'Kleine Terz', en: 'Minor third' },
  { id: '3M', de: 'Große Terz', en: 'Major third' },
  { id: '4P', de: 'Reine Quarte', en: 'Perfect fourth' },
  { id: '4A', de: 'Tritonus', en: 'Tritone' },
  { id: '5P', de: 'Reine Quinte', en: 'Perfect fifth' },
  { id: '6m', de: 'Kleine Sexte', en: 'Minor sixth' },
  { id: '6M', de: 'Große Sexte', en: 'Major sixth' },
  { id: '7m', de: 'Kleine Septime', en: 'Minor seventh' },
  { id: '7M', de: 'Große Septime', en: 'Major seventh' },
  { id: '8P', de: 'Oktave', en: 'Octave' },
] as const;
export type IntervalId = (typeof INTERVALS)[number]['id'];

export function intervalSemitones(id: IntervalId): number {
  return Interval.semitones(id);
}

export function noteAbove(root: string, id: IntervalId): string {
  return Note.pitchClass(Note.transpose(root, id));
}

/** Akkordtypen der Lektionen: tonal-Symbol und Anzeigename */
export const CHORD_TYPES = {
  M: { de: 'Dur-Dreiklang', en: 'Major triad' },
  m: { de: 'Moll-Dreiklang', en: 'Minor triad' },
  dim: { de: 'Verminderter Dreiklang', en: 'Diminished triad' },
  aug: { de: 'Übermäßiger Dreiklang', en: 'Augmented triad' },
  maj7: { de: 'Großer Septakkord (maj7)', en: 'Major seventh (maj7)' },
  m7: { de: 'Moll-Septakkord (m7)', en: 'Minor seventh (m7)' },
  '7': { de: 'Dominantseptakkord (7)', en: 'Dominant seventh (7)' },
  m7b5: { de: 'Halbverminderter Septakkord (m7♭5)', en: 'Half-diminished seventh (m7♭5)' },
  dim7: { de: 'Verminderter Septakkord (°7)', en: 'Diminished seventh (°7)' },
  sus2: { de: 'Sus2 (Sekunde statt Terz)', en: 'Sus2 (second instead of third)' },
  sus4: { de: 'Sus4 (Quarte statt Terz)', en: 'Sus4 (fourth instead of third)' },
  '5': { de: 'Powerchord (Grundton und Quinte)', en: 'Power chord (root and fifth)' },
} as const satisfies Record<string, LocalText>;
export type ChordType = keyof typeof CHORD_TYPES;

export function chordNotes(root: string, type: ChordType): string[] {
  return Chord.getChord(type, root).notes;
}

/** Enge Lage ab dem Grundton nahe dem mittleren C; `inversion` legt die untersten Töne eine Oktave hoch */
export function chordMidis(root: string, type: ChordType, inversion = 0): number[] {
  const pcs = chordNotes(root, type).map(chroma);
  const base = rootMidi(pcs[0] ?? 0);
  return pcs.map((p, i) => base + pc(p - (pcs[0] ?? 0)) + (i < inversion ? 12 : 0)).sort((a, b) => a - b);
}

export function notePc(name: string): number {
  return chroma(name);
}

// ── Kadenzen ──────────────────────────────────────────────────────────

/** Akkordfolge aus Stufen in spielbarer, stimmführungsnaher Lage */
export function progressionMidis(k: MusicalKey, numerals: readonly string[]): number[][] {
  let last: number[] = [];
  return numerals.map((n) => {
    const c = chordFor(k, n);
    const v = voiceChord(c.rootPc, c.pcs, last);
    last = v.upper;
    return [v.bass, ...v.upper];
  });
}

export function basicCadence(k: MusicalKey): string[] {
  return k.mode === 'major' ? ['I', 'IV', 'V', 'I'] : ['i', 'iv', 'V', 'i'];
}

/** Stufe nachschlagen (für „Was bedeutet V7?“) */
export function numeralFacts(
  k: MusicalKey,
  numeral: string,
): (DegreeChord & { cls: ChordClass; target?: string }) | null {
  const d = degree(k.mode, numeral);
  if (!d) return null;
  return { ...chordFor(k, numeral), cls: d.cls, ...(d.target ? { target: d.target } : {}) };
}
