import { describe, expect, it } from 'vitest';
import { detectChord } from '../chord-detection/chord';
import { allKeys, pc, speller, type MusicalKey, type Mode } from '../key-detection/key';
import { harmonyXml } from '../export/musicxml';
import { CLASS_PCS, CLASS_QUALITY, CLASS_SUFFIX, degree, DEGREES, type ChordClass } from './degrees';
import { chordFromScale, LIGHT_HIGH, LIGHT_LOW, romanFor, suggestNext, voiceChord } from './harmony';
import {
  advanceBlues,
  BLUES_12,
  bluesDegree,
  dominantRoots,
  lightShapeFor,
  STYLE_IDS,
  STYLES,
} from './styles';

const C: MusicalKey = { tonicPc: 0, mode: 'major' };
const Am: MusicalKey = { tonicPc: 9, mode: 'minor' };
const MODES: Mode[] = ['major', 'minor'];
const CLASSES = Object.keys(CLASS_PCS) as ChordClass[];

describe('Stufenvorrat', () => {
  it('hat eindeutige Namen und auflösbare Ziele', () => {
    for (const mode of MODES) {
      const names = DEGREES[mode].map((d) => d.numeral);
      expect(new Set(names).size).toBe(names.length);
      for (const d of DEGREES[mode]) if (d.target) expect(degree(mode, d.target), d.numeral).toBeDefined();
    }
  });
  it('beschreibt jede Akkordklasse vollständig', () => {
    for (const cls of CLASSES) {
      expect(CLASS_PCS[cls][0]).toBe(0);
      expect(CLASS_SUFFIX[cls]).toBeDefined();
      const xml = harmonyXml(
        { tick: 0, label: 'C', root: 'C', bass: 'C', quality: CLASS_QUALITY[cls], suffix: CLASS_SUFFIX[cls] },
        0,
      );
      expect(xml).toMatch(/<kind [^>]*>[a-z-]+<\/kind>/);
      expect(xml).not.toContain('other');
    }
  });
  it.each(CLASSES)('%s: volles Voicing wird als derselbe Akkord erkannt', (cls) => {
    for (let root = 0; root < 12; root++) {
      const v = voiceChord(
        root,
        CLASS_PCS[cls].map((i) => pc(root + i)),
      );
      const c = detectChord([v.bass, ...v.upper], speller(null))!;
      expect(c.quality).toBe(CLASS_QUALITY[cls]);
      expect(c.rootPc).toBe(root);
      expect(c.suffix).toBe(CLASS_SUFFIX[cls]);
      // Spielbar: höchstens eine Dezime in der rechten Hand
      expect(v.upper[v.upper.length - 1]! - v.upper[0]!).toBeLessThanOrEqual(16);
    }
  });
});

describe.each(STYLE_IDS)('Stil %s', (id) => {
  const style = STYLES[id];
  it.each(MODES)('%s: jede Zeile ist normierbar, alle Stufen existieren', (mode) => {
    const table = style.transitions[mode];
    expect(table.start).toBeDefined();
    const known = new Set(style.degrees[mode].map((d) => d.numeral));
    for (const [from, row] of Object.entries(table)) {
      if (from !== 'start') expect(known.has(from), from).toBe(true);
      const weights = Object.values(row);
      expect(weights.every((w) => Number.isFinite(w) && w > 0)).toBe(true);
      const sum = weights.reduce((a, b) => a + b, 0);
      expect(sum, from).toBeGreaterThan(0);
      for (const to of Object.keys(row)) {
        expect(known.has(to), `${from} → ${to}`).toBe(true);
        // keine Sackgassen: jedes Ziel hat selbst eine Zeile
        expect(table[to], `${to} ohne Zeile`).toBeDefined();
      }
    }
  });
  it.each(MODES)('%s: nur erlaubte Akkordklassen, Progressionen aus bekannten Stufen', (mode) => {
    for (const d of style.degrees[mode]) expect(style.classes, d.numeral).toContain(d.cls);
    expect(style.progressions[mode].length).toBeGreaterThan(0);
    for (const n of style.progressions[mode].flat())
      expect(style.transitions[mode][n], `Progression mit ${n}`).toBeDefined();
  });
  it('liefert in jeder Tonart nach jedem Akkord mindestens 4 Vorschläge', () => {
    for (const key of allKeys()) {
      expect(suggestNext(null, key, 6, { style }).length).toBeGreaterThanOrEqual(4);
      for (const d of style.degrees[key.mode]) {
        const current = { rootPc: pc(key.tonicPc + d.semitones), quality: CLASS_QUALITY[d.cls] };
        for (const variety of [0, 0.5, 1]) {
          const list = suggestNext(current, key, 6, { style, variety });
          expect(list.length, `${id} ${key.mode} nach ${d.numeral}`).toBeGreaterThanOrEqual(4);
        }
      }
    }
  });
  it.each(MODES)('%s: findet die eigenen Stufen über romanFor wieder', (mode) => {
    const key: MusicalKey = { tonicPc: 2, mode };
    for (const d of style.degrees[mode]) {
      const r = romanFor({ rootPc: pc(2 + d.semitones), quality: CLASS_QUALITY[d.cls] }, key, style);
      expect(r?.semitones, d.numeral).toBe(d.semitones);
    }
  });
});

describe('Stilmerkmale', () => {
  const top = (style: keyof typeof STYLES, numeral: string, key = C) => {
    const d = degree(key.mode, numeral)!;
    return suggestNext({ rootPc: pc(key.tonicPc + d.semitones), quality: CLASS_QUALITY[d.cls] }, key, 6, {
      style: STYLES[style],
    }).map((s) => s.numeral);
  };
  it('Jazz: ii-V-I, Zwischendominanten, Tritonus-Substitution', () => {
    expect(top('jazz', 'ii7')[0]).toBe('V7');
    expect(top('jazz', 'ii7')).toContain('♭II7');
    expect(top('jazz', 'V7')[0]).toBe('Imaj7');
    expect(top('jazz', 'V7/ii')[0]).toBe('ii7');
    expect(top('jazz', 'iiø7', Am)[0]).toBe('V7');
    const sub = chordFromScale(degree('major', '♭II7')!, C);
    expect(sub.symbol).toBe('Db7');
  });
  it('Blues: Dominantseptakkorde auf I, IV und V', () => {
    expect(top('blues', 'I7')[0]).toBe('IV7');
    expect(top('blues', 'IV7')[0]).toBe('I7');
    expect(romanFor({ rootPc: 0, quality: 'dom7' }, C, STYLES.blues)?.numeral).toBe('I7');
    expect(top('blues', 'i7', Am)[0]).toBe('iv7');
  });
  it('Rock: Powerchords und Tauschakkorde', () => {
    expect(top('rock', 'I')[0]).toBe('♭VII');
    expect(top('rock', '♭VII5')[0]).toBe('IV5');
    expect(romanFor({ rootPc: 7, quality: 'power' }, C, STYLES.rock)?.numeral).toBe('V5');
  });
  it('Pop: ein Vorhalt darf sich auf demselben Grundton auflösen', () => {
    expect(top('pop', 'Vsus4')[0]).toBe('V');
    expect(top('pop', 'V')).not.toContain('V');
  });
  it('setzt eine begonnene Progression fort', async () => {
    const { SuggestionMemory } = await import('./variation');
    const memory = new SuggestionMemory();
    memory.push({ numeral: 'IV', rootPc: 5 }, []);
    const am = { rootPc: 4, quality: 'min' } as const;
    const plain = suggestNext(am, C, 6, { style: STYLES.pop });
    memory.clear();
    memory.push({ numeral: 'V', rootPc: 7 }, []);
    const guided = suggestNext(am, C, 6, { style: STYLES.pop, memory });
    // IV-V-iii → vi
    expect(plain[0]!.numeral).toBe('IV');
    expect(guided[0]!.numeral).toBe('vi');
  });
});

describe('12-Takt-Blues', () => {
  it.each(MODES)('%s: zwölf Takte aus Stufen des Stils', (mode) => {
    expect(BLUES_12[mode]).toHaveLength(12);
    for (const n of BLUES_12[mode]) expect(STYLES.blues.transitions[mode][n]).toBeDefined();
  });
  it('rückt nur beim passenden Grundton vor und beginnt danach von vorn', () => {
    expect(advanceBlues(0, 0, C)).toBe(1);
    expect(advanceBlues(0, 7, C)).toBe(0);
    expect(bluesDegree(4, 'major').numeral).toBe('IV7');
    let bar = 0;
    for (let i = 0; i < 12; i++) bar = advanceBlues(bar, pc(9 + bluesDegree(bar, 'minor').semitones), Am);
    expect(bar).toBe(0);
  });
});

describe('reduziertes Voicing', () => {
  const notes = (v: { bass: number; upper: number[] }) => [v.bass, ...v.upper];
  const all = (root: number, cls: ChordClass) => CLASS_PCS[cls].map((i) => pc(root + i));

  it.each(CLASSES)('%s: genau zwei Akkordtöne im spielbaren Bereich', (cls) => {
    for (let root = 0; root < 12; root++)
      for (const shape of ['root5', 'root3', 'guide'] as const)
        for (const ref of [undefined, [36, 40], [60, 64, 67], [84, 88]]) {
          const n = notes(voiceChord(root, all(root, cls), ref, { light: shape }));
          expect(n).toHaveLength(2);
          expect(n[1]! - n[0]!).toBeGreaterThan(0);
          expect(n[1]! - n[0]!).toBeLessThanOrEqual(12);
          for (const m of n) {
            expect(m).toBeGreaterThanOrEqual(LIGHT_LOW);
            expect(m).toBeLessThanOrEqual(LIGHT_HIGH);
            expect(all(root, cls)).toContain(pc(m));
          }
        }
  });
  it('Powerchord = Grundton + Quinte, Leittöne = Terz + Septime', () => {
    const p = notes(voiceChord(4, all(4, 'power'), undefined, { light: 'root5' }));
    expect(p.map(pc)).toEqual([4, 11]);
    const g = notes(voiceChord(7, all(7, 'dom7'), undefined, { light: 'guide' }));
    expect(new Set(g.map(pc))).toEqual(new Set([11, 5]));
  });
  it('führt die Leittöne im ii-V-I mit kleinsten Schritten', () => {
    let last: number[] = [];
    for (const [root, cls] of [
      [2, 'min7'],
      [7, 'dom7'],
      [0, 'maj7'],
    ] as const) {
      const n = notes(voiceChord(root, all(root, cls), last, { light: 'guide' }));
      if (last.length) n.forEach((m, i) => expect(Math.abs(m - last[i]!)).toBeLessThanOrEqual(2));
      last = n;
    }
  });
  it('Stil entscheidet in „Auto“, die Einstellung überschreibt', () => {
    expect(lightShapeFor(STYLES.rock, 'power', 'auto')).toBe('root5');
    expect(lightShapeFor(STYLES.rock, 'maj', 'auto')).toBeNull();
    expect(lightShapeFor(STYLES.jazz, 'min7', 'auto')).toBe('guide');
    expect(lightShapeFor(STYLES.jazz, 'dom13', 'auto')).toBeNull();
    expect(lightShapeFor(STYLES.jazz, 'min7', 'full')).toBeNull();
    expect(lightShapeFor(STYLES.classical, 'maj', 'auto')).toBeNull();
    for (const id of STYLE_IDS)
      for (const cls of CLASSES) expect(lightShapeFor(STYLES[id], cls, 'light')).not.toBeNull();
  });
  it('kennt die Dominanten je Stil', () => {
    expect(dominantRoots(STYLES.jazz, C)).toEqual(expect.arrayContaining([7]));
    expect(dominantRoots(STYLES.pop, C)).toEqual([7]);
    expect(new Set(dominantRoots(STYLES.blues, C))).toEqual(new Set([0, 5, 7, 10]));
    // Nie beide Deutungen eines Tritonus zugleich
    for (const id of STYLE_IDS)
      for (const key of allKeys()) {
        const r = dominantRoots(STYLES[id], key);
        expect(r.some((x) => r.includes(pc(x + 6)))).toBe(false);
      }
  });
});
