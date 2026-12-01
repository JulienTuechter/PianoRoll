import { Chord, Note } from 'tonal';
import { pc } from '../key-detection/key';

export type ChordQuality =
  | 'maj'
  | 'min'
  | 'dim'
  | 'aug'
  | 'dom7'
  | 'maj7'
  | 'min7'
  | 'hdim7'
  | 'dim7'
  | 'sus4'
  | 'sus2'
  | 'maj6'
  | 'min6'
  | 'power'
  | 'other';

export interface DetectedChord {
  /** Anzeigename, z. B. "Am7/E" */
  symbol: string;
  root: string;
  rootPc: number;
  bass: string;
  bassPc: number;
  quality: ChordQuality;
  /** tonal-Typname, z. B. "minor seventh" */
  typeName: string;
  /** 0 = Grundstellung, 1 = 1. Umkehrung … ; −1 = Basston ist kein Akkordton */
  inversion: number;
  /** Akkordtöne als Tonhöhenklassen, Grundton zuerst */
  pcs: number[];
  /** Symbol-Suffix ohne Grundton/Bass, z. B. "m7" */
  suffix: string;
  /** Nur zwei Töne gespielt: Powerchord, Leittöne (Terz und Septime) oder der erwartete reduzierte Akkord */
  dyad?: { shape: 'power' | 'guide' | 'expected'; assumed: boolean };
}

interface TypeInfo {
  quality: ChordQuality;
  suffix: string;
  /** Gebräuchlichkeit – entscheidet bei mehrdeutigen Tönen (z. B. Am7/E vs. C6/E) */
  weight: number;
}

const TYPES: Record<string, TypeInfo> = {
  major: { quality: 'maj', suffix: '', weight: 100 },
  minor: { quality: 'min', suffix: 'm', weight: 98 },
  'dominant seventh': { quality: 'dom7', suffix: '7', weight: 95 },
  'minor seventh': { quality: 'min7', suffix: 'm7', weight: 90 },
  'major seventh': { quality: 'maj7', suffix: 'maj7', weight: 88 },
  diminished: { quality: 'dim', suffix: '°', weight: 85 },
  'half-diminished': { quality: 'hdim7', suffix: 'm7♭5', weight: 84 },
  'diminished seventh': { quality: 'dim7', suffix: '°7', weight: 83 },
  'suspended fourth': { quality: 'sus4', suffix: 'sus4', weight: 80 },
  'suspended second': { quality: 'sus2', suffix: 'sus2', weight: 76 },
  sixth: { quality: 'maj6', suffix: '6', weight: 72 },
  'minor sixth': { quality: 'min6', suffix: 'm6', weight: 70 },
  augmented: { quality: 'aug', suffix: '+', weight: 68 },
  'dominant ninth': { quality: 'dom7', suffix: '9', weight: 66 },
  'major ninth': { quality: 'maj7', suffix: 'maj9', weight: 64 },
  'minor ninth': { quality: 'min7', suffix: 'm9', weight: 64 },
  'suspended fourth seventh': { quality: 'dom7', suffix: '7sus4', weight: 62 },
};

/**
 * Typen ohne Namen in tonal, nur für das Live-Spiel (nicht für die Analyse von Stücken, dort würden Melodietöne
 * zu Nonen). Schlüssel: tonal-Alias. Nur in Grundstellung.
 */
const LIVE_TYPES: Record<string, TypeInfo & { typeName: string }> = {
  Madd9: { quality: 'maj', suffix: 'add9', weight: 60, typeName: 'added ninth' },
  '13no5': { quality: 'dom7', suffix: '13', weight: 60, typeName: 'dominant thirteenth' },
};

const DEFAULT_WEIGHT = 30;
const ROOT_POSITION_BONUS = 20;

function prettify(suffix: string): string {
  return suffix.replace(/b(\d)/g, '♭$1').replace(/#(\d)/g, '♯$1');
}

/**
 * Erkennt einen Akkord aus Tonhöhenklassen mit gegebenem Basston.
 * tonal liefert mehrere Deutungen; die gebräuchlichste gewinnt (Grundstellung leicht bevorzugt).
 */
export function detectChordFromPcs(
  pcs: readonly number[],
  bassPc: number,
  spell: (pc: number) => string,
  live = false,
): DetectedChord | null {
  const unique = [...new Set(pcs.map(pc))];
  if (unique.length < 3) return null;
  const ordered = [pc(bassPc), ...unique.filter((p) => p !== pc(bassPc))];
  const names = ordered.map(spell);
  const candidates = Chord.detect(names);

  let best: { chord: DetectedChord; score: number } | null = null;
  for (const name of candidates) {
    const c = Chord.get(name);
    if (c.empty || !c.tonic) continue;
    const rootPc = Note.chroma(c.tonic);
    const extra = live && rootPc === pc(bassPc) ? LIVE_TYPES[c.aliases[0] ?? ''] : undefined;
    const info = TYPES[c.type] ?? extra;
    if (rootPc === undefined || Number.isNaN(rootPc)) continue;
    const chordPcs = (extra ? c : Chord.getChord(c.type, c.tonic)).notes.map((n) => Note.chroma(n) ?? 0);
    const inversion = chordPcs.indexOf(pc(bassPc));
    const root = spell(rootPc);
    const bass = spell(bassPc);
    const suffix = prettify(info ? info.suffix : (c.aliases[0] ?? ''));
    const chord: DetectedChord = {
      symbol: `${root}${suffix}${rootPc === pc(bassPc) ? '' : `/${bass}`}`,
      root,
      rootPc,
      bass,
      bassPc: pc(bassPc),
      quality: info?.quality ?? 'other',
      typeName: extra?.typeName ?? c.type,
      inversion,
      pcs: chordPcs,
      suffix,
    };
    // Grundstellung deutlich bevorzugen: C-E-G-A mit C im Bass = C6, mit E im Bass dagegen Am7/E
    const score = (info?.weight ?? DEFAULT_WEIGHT) + (rootPc === pc(bassPc) ? ROOT_POSITION_BONUS : 0);
    if (!best || score > best.score) best = { chord, score };
  }
  return best?.chord ?? null;
}

/** Gebräuchlichkeit eines Akkords (für den Vergleich verschiedener Lesarten). */
export function chordScore(c: DetectedChord): number {
  return (TYPES[c.typeName]?.weight ?? DEFAULT_WEIGHT) + (c.rootPc === c.bassPc ? ROOT_POSITION_BONUS : 0);
}

/** Gleicher Akkord mit anderem Basston (z. B. nach dem Zusammenfassen von Abschnitten). */
export function withBass(c: DetectedChord, bassPc: number, spell: (pc: number) => string): DetectedChord {
  const b = pc(bassPc);
  const bass = spell(b);
  return {
    ...c,
    bass,
    bassPc: b,
    inversion: c.pcs.indexOf(b),
    symbol: `${c.root}${c.suffix}${c.rootPc === b ? '' : `/${bass}`}`,
  };
}

/** Gleicher Akkord, neu benannt (z. B. nach Tonartwechsel: C# → Db). */
export function respell(c: DetectedChord, spell: (pc: number) => string): DetectedChord {
  const root = spell(c.rootPc);
  const bass = spell(c.bassPc);
  return { ...c, root, bass, symbol: `${root}${c.suffix}${c.rootPc === c.bassPc ? '' : `/${bass}`}` };
}

/** Gehört der Akkordtyp zu den gebräuchlichen (bekannten) Typen? */
export function isCommonChord(c: DetectedChord): boolean {
  return c.typeName in TYPES || Object.values(LIVE_TYPES).some((t) => t.typeName === c.typeName);
}

/** Reduzierter Akkord, der gerade vorgeschlagen wird (zwei Töne, der Grundton darf fehlen) */
export interface ExpectedDyad {
  rootPc: number;
  quality: ChordQuality;
  suffix: string;
  typeName: string;
  pcs: readonly number[];
  low: number;
  high: number;
}

/** Was über zwei Töne hinaus bekannt ist und eine Deutung eindeutig machen kann */
export interface DyadContext {
  /** Grundtöne, auf denen in Tonart und Stil ein Dominantseptakkord zu Hause ist (entscheidet den Tritonus) */
  dominantRoots?: readonly number[];
  /** Gerade vorgeschlagene reduzierte Akkorde */
  expected?: readonly ExpectedDyad[];
}

/**
 * Zwei Tonhöhenklassen, nur wenn die Deutung eindeutig ist:
 * 1. genau die zwei Töne eines vorgeschlagenen reduzierten Akkords (als Annahme markiert),
 * 2. Quinte über dem Basston = Powerchord,
 * 3. Tritonus = Terz und Septime der einen Dominante, die in der Tonart liegt.
 * Reine Terzen, Sexten, Quarten und Sekunden bleiben unbenannt.
 */
export function detectDyad(
  midis: readonly number[],
  spell: (pc: number) => string,
  ctx: DyadContext = {},
): DetectedChord | null {
  const low = pc(Math.min(...midis));
  const others = [...new Set(midis.map(pc))].filter((p) => p !== low);
  const high = others[0];
  if (others.length !== 1 || high === undefined) return null;
  const make = (
    rootPc: number,
    c: Pick<DetectedChord, 'quality' | 'suffix' | 'typeName' | 'dyad'>,
    pcs: readonly number[],
  ): DetectedChord => {
    const root = spell(rootPc);
    // Ohne Grundton im Bass wäre „G7/B“ irreführend: reduzierte Akkorde heißen immer nach dem Grundton
    return {
      ...c,
      symbol: root + c.suffix,
      root,
      rootPc,
      bass: root,
      bassPc: rootPc,
      inversion: 0,
      pcs: [...pcs],
    };
  };

  const matches = (ctx.expected ?? []).filter((e) => pc(e.low) === low && pc(e.high) === high);
  const names = new Set(matches.map((e) => `${e.rootPc}${e.suffix}`));
  const hit = matches[0];
  if (hit && names.size === 1)
    return make(
      hit.rootPc,
      {
        quality: hit.quality,
        suffix: hit.suffix,
        typeName: hit.typeName,
        dyad: { shape: 'expected', assumed: true },
      },
      hit.pcs,
    );

  const interval = pc(high - low);
  if (interval === 7)
    return make(
      low,
      { quality: 'power', suffix: '5', typeName: 'fifth', dyad: { shape: 'power', assumed: false } },
      [low, high],
    );
  if (interval === 6) {
    // Terz und Septime von (tief − 4) oder, als Tritonus-Vertreter, von (hoch − 4)
    const roots = [pc(low - 4), pc(high - 4)].filter((r) => ctx.dominantRoots?.includes(r));
    const root = roots[0];
    if (roots.length === 1 && root !== undefined)
      return make(
        root,
        {
          quality: 'dom7',
          suffix: '7',
          typeName: 'dominant seventh',
          dyad: { shape: 'guide', assumed: false },
        },
        [0, 4, 7, 10].map((i) => pc(root + i)),
      );
  }
  return null;
}

/**
 * Akkord aus gerade klingenden MIDI-Noten (tiefste Note = Bass).
 * Ergibt die volle Tonmenge nur einen exotischen Typ (z. B. bei Clustern), wird die gebräuchlichste Teilmenge
 * gesucht, die möglichst viele Töne abdeckt – „C“ mit Zusatztönen statt „Em♭6♭9/C“.
 * Zwei Tonhöhenklassen gehen an detectDyad (mit `dyads: null` abgeschaltet).
 */
export function detectChord(
  midis: Iterable<number>,
  spell: (pc: number) => string,
  dyads: DyadContext | null = {},
): DetectedChord | null {
  const list = [...midis];
  if (list.length < 2) return null;
  if (new Set(list.map(pc)).size === 2) return dyads ? detectDyad(list, spell, dyads) : null;
  const bass = Math.min(...list);
  const full = detectChordFromPcs(list, bass, spell, true);
  if (full && isCommonChord(full)) return full;

  const pcs = [...new Set(list.map(pc))];
  if (pcs.length < 3 || pcs.length > 7) return full;
  const bassPc = pc(bass);
  let best: { chord: DetectedChord; score: number } | null = null;
  for (let mask = 1; mask < 1 << pcs.length; mask++) {
    const subset = pcs.filter((_, i) => mask & (1 << i));
    if (subset.length < 3 || subset.length === pcs.length) continue;
    const hasBass = subset.includes(bassPc);
    const chord = detectChordFromPcs(subset, hasBass ? bassPc : subset[0]!, spell);
    if (!chord || !isCommonChord(chord)) continue;
    const score = chordScore(chord) + 40 * (subset.length / pcs.length) - (hasBass ? 0 : 15);
    if (!best || score > best.score) best = { chord, score };
  }
  if (!best) return full;
  // Basston beibehalten, auch wenn er kein Akkordton ist (z. B. „C/D“)
  return best.chord.bassPc === bassPc ? best.chord : withBass(best.chord, bassPc, spell);
}

const INVERSION_LABEL = ['Grundstellung', '1. Umkehrung', '2. Umkehrung', '3. Umkehrung'];

/** Beschreibung auf Deutsch, z. B. „Moll-Septakkord, 2. Umkehrung“. */
export function describeChord(c: DetectedChord): string {
  const names: Record<ChordQuality, string> = {
    maj: 'Dur-Dreiklang',
    min: 'Moll-Dreiklang',
    dim: 'verminderter Dreiklang',
    aug: 'übermäßiger Dreiklang',
    dom7: 'Dominantseptakkord',
    maj7: 'großer Septakkord (maj7)',
    min7: 'Moll-Septakkord',
    hdim7: 'halbverminderter Septakkord',
    dim7: 'verminderter Septakkord',
    sus4: 'Quartvorhalt (sus4)',
    sus2: 'Sekundvorhalt (sus2)',
    maj6: 'Dur mit Sexte',
    min6: 'Moll mit Sexte',
    power: 'Powerchord',
    other: c.typeName || 'Akkord',
  };
  const inv =
    c.inversion < 0 ? `Bass ${c.bass}` : (INVERSION_LABEL[c.inversion] ?? `${c.inversion}. Umkehrung`);
  return `${names[c.quality]}, ${inv}`;
}
