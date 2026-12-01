import { describe, expect, it } from 'vitest';
import type { ChordQuality } from '../chord-detection/chord';
import { allKeys, type MusicalKey } from '../key-detection/key';
import { CLASS_QUALITY } from './degrees';
import { romanFor, scalePcs, suggestNext, type ChordSuggestion } from './harmony';
import { STYLE_IDS, STYLES, type Style } from './styles';
import { surpriseChord } from './surprise';
import { drawChords, seededRng, SuggestionMemory } from './variation';

const C: MusicalKey = { tonicPc: 0, mode: 'major' };
const Am: MusicalKey = { tonicPc: 9, mode: 'minor' };

const QUALITIES: ChordQuality[] = ['maj', 'min', 'dom7', 'dim', 'maj7', 'min7', 'sus4'];

/** Immer dem ersten Vorschlag folgen und die Würfe festhalten. */
function follow(variety: number, seed: number, turns: number, style?: Style, key = C): ChordSuggestion[][] {
  const memory = new SuggestionMemory(12);
  const rng = seededRng(seed);
  const rolls: ChordSuggestion[][] = [];
  let current: { rootPc: number; quality: ChordQuality } | null = null;
  for (let i = 0; i < turns; i++) {
    const list = suggestNext(current, key, 6, { variety, rng, memory, ...(style ? { style } : {}) });
    const numeral = current ? romanFor(current, key, style)?.numeral : undefined;
    memory.push(current && numeral ? { numeral, rootPc: current.rootPc } : null, list);
    rolls.push(list);
    const top: ChordSuggestion = list[0]!;
    current = { rootPc: top.rootPc, quality: CLASS_QUALITY[top.cls] };
  }
  return rolls;
}

const tops = (rolls: ChordSuggestion[][]) => rolls.map((r) => r[0]!.numeral);

describe('Abwechslung 0', () => {
  it('liefert dieselbe Reihenfolge wie bisher, unabhängig von Zufall und Gedächtnis', () => {
    const memory = new SuggestionMemory();
    for (const key of [C, Am])
      for (const rootPc of Array.from({ length: 12 }, (_, i) => i))
        for (const quality of QUALITIES) {
          const before = suggestNext({ rootPc, quality }, key);
          memory.push({ numeral: 'I', rootPc: 0 }, before);
          for (const seed of [1, 2]) {
            const opts = { variety: 0, rng: seededRng(seed), memory };
            expect(suggestNext({ rootPc, quality }, key, 6, opts)).toEqual(before);
            // Der Stil „Klassik“ ist die bisherige Logik
            const viaStyle = suggestNext({ rootPc, quality }, key, 6, { ...opts, style: STYLES.classical });
            expect(viaStyle).toEqual(before);
          }
        }
  });

  it('hält die bisherige Reihenfolge fest', () => {
    const numerals = (rootPc: number, quality: ChordQuality, key: MusicalKey) =>
      suggestNext({ rootPc, quality }, key).map((s) => s.numeral);
    expect(numerals(0, 'maj', C)).toEqual(['IV', 'V', 'vi', 'ii', 'V7', 'iii']);
    expect(numerals(9, 'min', C)).toEqual(['ii', 'IV', 'V', 'I', 'iii', 'V7']);
    expect(numerals(9, 'min', Am)).toEqual(['iv', 'V', 'VI', 'III', 'VII', 'V7']);
  });
});

describe('hohe Abwechslung', () => {
  it.each([1, 7, 42])('bringt über 200 Züge deutlich mehr verschiedene Akkorde (Seed %i)', (seed) => {
    const calm = new Set(tops(follow(0, seed, 200)));
    const wild = new Set(tops(follow(1, seed, 200)));
    expect(wild.size).toBeGreaterThanOrEqual(calm.size + 4);
  });

  it.each([1, 7, 42])(
    'schlägt nie zweimal hintereinander denselben Akkord zuoberst vor (Seed %i)',
    (seed) => {
      for (const id of STYLE_IDS)
        for (const key of [C, Am])
          for (const v of [0.1, 0.4, 1]) {
            const t = tops(follow(v, seed, 200, STYLES[id], key));
            t.forEach((n, i) => i > 0 && expect(n, `${id} ${key.mode} ${v} #${i}`).not.toBe(t[i - 1]));
          }
    },
  );

  it('wiederholt sich auch dann nicht, wenn derselbe Akkord immer wieder gespielt wird', () => {
    const memory = new SuggestionMemory();
    const rng = seededRng(5);
    let last = '';
    for (let i = 0; i < 200; i++) {
      const list = suggestNext({ rootPc: 7, quality: 'dom7' }, C, 6, { variety: 1, rng, memory });
      memory.push({ numeral: 'V7', rootPc: 7 }, list);
      expect(list[0]!.numeral).not.toBe(last);
      last = list[0]!.numeral;
    }
  });

  it('ist mit gleichem Seed reproduzierbar und enthält keine doppelten Vorschläge', () => {
    expect(follow(1, 3, 50)).toEqual(follow(1, 3, 50));
    for (const list of follow(1, 3, 50)) expect(new Set(list.map((c) => c.numeral)).size).toBe(list.length);
  });
});

describe('Gedächtnis', () => {
  const V = { numeral: 'V', rootPc: 7 };
  it('ist ein Ringpuffer', () => {
    const m = new SuggestionMemory(8);
    for (let i = 0; i < 30; i++) m.push(V, []);
    expect(m.size).toBe(8);
    m.pop();
    expect(m.size).toBe(7);
    m.clear();
    expect(m.lastTop).toBeNull();
  });
  it('gewichtet gleiche Stufe stärker als gleichen Grundton und vergisst mit der Zeit', () => {
    const m = new SuggestionMemory();
    m.push(V, []);
    const fresh = m.staleness(V);
    expect(fresh).toBeGreaterThan(m.staleness({ numeral: 'V7', rootPc: 7 }));
    expect(m.staleness({ numeral: 'I', rootPc: 0 })).toBe(0);
    m.push(null, []);
    expect(m.staleness(V)).toBeLessThan(fresh);
  });
  it('drängt kürzlich Vorgeschlagenes zurück', () => {
    const pool = [
      { ...V, probability: 0.5 },
      { numeral: 'IV', rootPc: 5, probability: 0.5 },
      { numeral: 'ii', rootPc: 2, probability: 0.5 },
    ];
    const memory = new SuggestionMemory();
    // V stand vor zwei Würfen oben: die Sperre fürs direkte Wiederholen greift also nicht
    memory.push(null, [V]);
    memory.push(null, []);
    const rng = seededRng(9);
    let first = 0;
    for (let i = 0; i < 1000; i++)
      if (drawChords(pool, 1, { variety: 1, rng, memory })[0]!.numeral === 'V') first++;
    expect(first).toBeLessThan(250);
  });
});

describe('Überrasche mich', () => {
  it('schlägt in jeder Tonart nur Akkorde außerhalb der Leiter vor', () => {
    const rng = seededRng(11);
    for (const key of allKeys()) {
      const scale = scalePcs(key);
      for (let i = 0; i < 20; i++) {
        const c = surpriseChord(null, key, { rng })!;
        expect(
          c.pcs.some((p) => !scale.includes(p)),
          `${c.symbol} in ${key.tonicPc} ${key.mode}`,
        ).toBe(true);
      }
    }
  });
  it('begründet Zwischendominanten mit ihrem Ziel und lässt Bekanntes aus', () => {
    const rng = seededRng(2);
    const seen = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const c = surpriseChord({ rootPc: 5 }, C, { rng, exclude: ['Ab'] })!;
      seen.add(c.numeral);
      expect(c.rootPc).not.toBe(5);
      expect(c.symbol).not.toBe('Ab');
      if (c.numeral === 'V7/vi') expect(c.reason).toEqual({ kind: 'secondary', target: 'vi' });
    }
    expect(seen.size).toBeGreaterThan(4);
  });
  it('löst eine gespielte Zwischendominante zu ihrem Ziel auf, auch in Stilen ohne sie', () => {
    const next = suggestNext({ rootPc: 9, quality: 'dom7' }, C, 6, { style: STYLES.pop });
    expect(next[0]!.numeral).toBe('ii');
  });
});
