import { describe, expect, it } from 'vitest';
import { detectChord } from '../chord-detection/chord';
import { DEGREES } from '../harmony-suggestions/degrees';
import { allKeys, keyFifths, keyTonicName, pc, sameKey, speller } from '../key-detection/key';
import { LESSONS, lessonById, lessonForNumeral, MODULES, nextLesson } from './lessons';
import {
  basicCadence,
  CHORD_TYPES,
  chordMidis,
  chordNotes,
  CIRCLE,
  circleIndex,
  circleLabel,
  degreeChords,
  INTERVALS,
  intervalSemitones,
  key,
  keyFacts,
  keyText,
  noteAbove,
  notePc,
  numeralFacts,
  pretty,
  progressionMidis,
  relativeKey,
  SCALES,
  scaleMidis,
  scaleNotes,
  scaleTypePcs,
  type ChordType,
  type ScaleType,
} from './music';

/** Fest eingetragen, nicht berechnet: Vorzeichen und Paralleltonart */
const MAJOR: [name: string, signature: number, accidentals: string, relative: string][] = [
  ['C', 0, '', 'A'],
  ['G', 1, 'F#', 'E'],
  ['D', 2, 'F# C#', 'B'],
  ['A', 3, 'F# C# G#', 'F#'],
  ['E', 4, 'F# C# G# D#', 'C#'],
  ['B', 5, 'F# C# G# D# A#', 'G#'],
  ['F#', 6, 'F# C# G# D# A# E#', 'D#'],
  ['Db', -5, 'Bb Eb Ab Db Gb', 'Bb'],
  ['Ab', -4, 'Bb Eb Ab Db', 'F'],
  ['Eb', -3, 'Bb Eb Ab', 'C'],
  ['Bb', -2, 'Bb Eb', 'G'],
  ['F', -1, 'Bb', 'D'],
];
const MINOR: [name: string, signature: number, relative: string][] = [
  ['A', 0, 'C'],
  ['E', 1, 'G'],
  ['B', 2, 'D'],
  ['F#', 3, 'A'],
  ['C#', 4, 'E'],
  ['G#', 5, 'B'],
  ['Eb', -6, 'Gb'],
  ['Bb', -5, 'Db'],
  ['F', -4, 'Ab'],
  ['C', -3, 'Eb'],
  ['G', -2, 'Bb'],
  ['D', -1, 'F'],
];

describe('Tonarten', () => {
  it.each(MAJOR)('%s-Dur', (name, signature, accidentals, relative) => {
    const f = keyFacts(key(name));
    expect(f.signature).toBe(signature);
    expect(f.accidentals.join(' ')).toBe(accidentals);
    expect(f.relativeName).toBe(relative);
    expect(f.relative).toEqual({ tonicPc: notePc(relative), mode: 'minor' });
  });
  it.each(MINOR)('%s-Moll', (name, signature, relative) => {
    const f = keyFacts(key(`${name}m`));
    expect(f.signature).toBe(signature);
    expect(f.relativeName).toBe(relative);
    expect(f.relative).toEqual({ tonicPc: notePc(relative), mode: 'major' });
  });
  it('stimmt mit den Vorzeichen des Notenexports überein', () => {
    for (const k of allKeys()) expect(keyFacts(k).signature).toBe(keyFifths(k));
  });
  it('Parallele der Parallele ist die Tonart selbst; Nachbarn liegen eine Quinte entfernt', () => {
    for (const k of allKeys()) {
      const f = keyFacts(k);
      expect(sameKey(relativeKey(relativeKey(k)), k)).toBe(true);
      expect(circleIndex(f.dominant)).toBe(pc(circleIndex(k) + 1));
      expect(circleIndex(f.subdominant)).toBe(pc(circleIndex(k) - 1));
      expect(circleIndex(f.relative)).toBe(circleIndex(k));
      expect(f.accidentals).toHaveLength(Math.abs(f.signature));
    }
  });
  it('der Kreis enthält jede Tonart genau einmal, unten mit beiden Namen', () => {
    const seen = new Set(CIRCLE.flatMap((c) => [keyText(c.major).en, keyText(c.minor).en]));
    expect(seen.size).toBe(24);
    expect(circleLabel(key('F#'))).toBe('F♯/G♭');
    expect(circleLabel(key('Ebm'))).toBe('d♯/e♭');
    expect(circleLabel(key('Bb'))).toBe('B♭');
    expect(circleLabel(key('Bbm'))).toBe('b♭');
    expect(() => key('H')).toThrow();
  });
  it('benennt Tonarten in beiden Sprachen', () => {
    expect(keyText(key('F#m'))).toEqual({ de: 'f♯-Moll', en: 'F♯ minor' });
    expect(pretty('Bbb')).toBe('B♭♭');
  });
});

describe('Stufenakkorde', () => {
  const show = (name: string) =>
    degreeChords(key(name)).map((d) => `${d.numeral}=${d.symbol}:${d.fn[0]!.toUpperCase()}`);
  it('C-Dur', () => {
    expect(show('C')).toEqual(['I=C:T', 'ii=Dm:S', 'iii=Em:T', 'IV=F:S', 'V=G:D', 'vi=Am:T', 'vii°=B°:D']);
  });
  it('E♭-Dur und f♯-Moll', () => {
    expect(degreeChords(key('Eb')).map((d) => d.symbol)).toEqual(['Eb', 'Fm', 'Gm', 'Ab', 'Bb', 'Cm', 'D°']);
    expect(degreeChords(key('F#m')).map((d) => d.symbol)).toEqual(['F#m', 'G#°', 'A', 'Bm', 'C#', 'D', 'E']);
  });
  it('a-Moll: fünfte Stufe als Dur-Dominante', () => {
    expect(show('Am')).toEqual(['i=Am:T', 'ii°=B°:S', 'III=C:T', 'iv=Dm:S', 'V=E:D', 'VI=F:S', 'VII=G:D']);
  });
  it('liegen in jeder Tonart auf der Tonleiter', () => {
    for (const k of allKeys()) {
      const scale = keyFacts(k).scale.map(notePc);
      const leading = pc(k.tonicPc + 11);
      for (const d of degreeChords(k))
        for (const p of d.pcs)
          expect(
            scale.includes(p) || (d.numeral === 'V' && p === leading),
            `${keyTonicName(k)} ${d.numeral}`,
          ).toBe(true);
    }
  });
  it('schlägt einzelne Stufen nach', () => {
    expect(numeralFacts(key('C'), 'V7')).toMatchObject({ symbol: 'G7', fn: 'dominant' });
    expect(numeralFacts(key('C'), 'V7/ii')).toMatchObject({ symbol: 'A7', target: 'ii' });
    expect(numeralFacts(key('C'), 'xyz')).toBeNull();
  });
});

describe('Tonleitern', () => {
  const EXPECTED: Record<ScaleType, number[]> = {
    major: [0, 2, 4, 5, 7, 9, 11],
    'natural minor': [0, 2, 3, 5, 7, 8, 10],
    'harmonic minor': [0, 2, 3, 5, 7, 8, 11],
    'melodic minor': [0, 2, 3, 5, 7, 9, 11],
    dorian: [0, 2, 3, 5, 7, 9, 10],
    phrygian: [0, 1, 3, 5, 7, 8, 10],
    lydian: [0, 2, 4, 6, 7, 9, 11],
    mixolydian: [0, 2, 4, 5, 7, 9, 10],
    locrian: [0, 1, 3, 5, 6, 8, 10],
    'major pentatonic': [0, 2, 4, 7, 9],
    'minor pentatonic': [0, 3, 5, 7, 10],
    blues: [0, 3, 5, 6, 7, 10],
  };
  it.each(Object.keys(SCALES) as ScaleType[])('%s', (type) => {
    for (const root of ['C', 'F#', 'Bb', 'E']) {
      const r = notePc(root);
      expect(scaleTypePcs(root, type)).toEqual(EXPECTED[type].map((s) => pc(r + s)));
      const m = scaleMidis(root, type);
      expect(m[m.length - 1]! - m[0]!).toBe(12);
      expect([...m].sort((a, b) => a - b)).toEqual(m);
    }
  });
  it('schreibt die Töne richtig', () => {
    expect(scaleNotes('F#', 'major').join(' ')).toBe('F# G# A# B C# D# E#');
    expect(scaleNotes('A', 'harmonic minor').join(' ')).toBe('A B C D E F G#');
  });
});

describe('Intervalle und Akkorde', () => {
  it('Intervalle haben 0 bis 12 Halbtöne', () => {
    expect(INTERVALS.map((i) => intervalSemitones(i.id))).toEqual(Array.from({ length: 13 }, (_, i) => i));
    expect(noteAbove('D', '3M')).toBe('F#');
    expect(noteAbove('Eb', '5P')).toBe('Bb');
  });
  it.each(Object.keys(CHORD_TYPES) as ChordType[])('%s wird von der Akkorderkennung bestätigt', (type) => {
    for (const root of ['C', 'E', 'Bb']) {
      const c = detectChord(chordMidis(root, type), speller(null))!;
      expect(c.rootPc).toBe(notePc(root));
      const quality = { M: 'maj', m: 'min', '7': 'dom7', m7: 'min7', m7b5: 'hdim7', '5': 'power' } as Record<
        string,
        string
      >;
      expect(c.quality).toBe(quality[type] ?? type);
    }
  });
  it('Umkehrungen legen Terz bzw. Quinte nach unten', () => {
    expect(pc(chordMidis('C', 'M', 1)[0]!)).toBe(4);
    expect(pc(chordMidis('C', 'M', 2)[0]!)).toBe(7);
    expect(chordNotes('B', 'm7b5')).toEqual(['B', 'D', 'F', 'A']);
  });
  it('Kadenzen lassen sich in jeder Tonart spielen', () => {
    for (const k of allKeys()) {
      const steps = progressionMidis(k, basicCadence(k));
      expect(steps).toHaveLength(4);
      expect(pc(steps[0]![0]!)).toBe(k.tonicPc);
      for (const m of steps.flat()) expect(m >= 36 && m <= 84).toBe(true);
    }
  });
});

describe('Lektionen', () => {
  it('fünf Module in der geplanten Reihenfolge, Kennungen eindeutig', () => {
    expect(MODULES.map((m) => m.id)).toEqual(['circle', 'intervals', 'scales', 'chords', 'functions']);
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
    const tasks = LESSONS.flatMap((l) => l.tasks.map((t) => t.id));
    expect(new Set(tasks).size).toBe(tasks.length);
  });
  it.each(LESSONS.map((l) => [l.id, l] as const))('%s ist vollständig', (_id, l) => {
    expect(l.text.length).toBeGreaterThan(0);
    expect(l.tasks.length).toBeGreaterThanOrEqual(3);
    expect(l.tasks.length).toBeLessThanOrEqual(5);
    for (const x of [l.title, ...l.text, ...l.tasks.flatMap((t) => [t.prompt, t.explain])]) {
      expect(x.de.trim()).not.toBe('');
      expect(x.en.trim()).not.toBe('');
    }
    for (const t of l.tasks) {
      if (t.type === 'choose-answer') {
        expect(t.options[t.correct]).toBeDefined();
        expect(new Set(t.options.map((o) => o.de)).size).toBe(t.options.length);
      }
      if (t.type === 'play-chord') expect(t.pcs.length).toBeGreaterThanOrEqual(2);
      if (t.type === 'play-notes') expect(t.notes.length).toBeGreaterThanOrEqual(2);
    }
    if (l.explore.kind === 'progressions') {
      for (const item of l.explore.items)
        for (const k of allKeys()) {
          const steps = item[k.mode] ?? [];
          expect(steps.length).toBeGreaterThan(0);
          expect(() => progressionMidis(k, steps)).not.toThrow();
        }
    }
  });
  it('verlinkt jede bekannte Stufe auf eine vorhandene Lektion', () => {
    for (const mode of ['major', 'minor'] as const)
      for (const d of DEGREES[mode]) expect(lessonById(lessonForNumeral(d.numeral)), d.numeral).toBeDefined();
    expect(lessonForNumeral('V7')).toBe('chords-sevenths');
    expect(lessonForNumeral('V7/ii')).toBe('functions-251');
    expect(lessonForNumeral('Isus4')).toBe('chords-sus-power');
    expect(lessonForNumeral('♭VII5')).toBe('chords-sus-power');
    expect(lessonForNumeral('IV')).toBe('functions-tsd');
  });
  it('kennt die nächste Lektion', () => {
    expect(nextLesson(LESSONS[0]!.id)).toBe(LESSONS[1]);
    expect(nextLesson(LESSONS[LESSONS.length - 1]!.id)).toBeUndefined();
  });
});
