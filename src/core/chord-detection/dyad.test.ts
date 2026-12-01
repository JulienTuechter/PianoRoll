import { describe, expect, it } from 'vitest';
import { speller, type MusicalKey } from '../key-detection/key';
import { detectChord, detectChordFromPcs, respell, type ExpectedDyad } from './chord';

const C: MusicalKey = { tonicPc: 0, mode: 'major' };
const spell = speller(C);

const dm7: ExpectedDyad = {
  rootPc: 2,
  quality: 'min7',
  suffix: 'm7',
  typeName: 'min7',
  pcs: [2, 5, 9, 0],
  low: 53,
  high: 60,
};

describe('Zwei Töne', () => {
  it('erkennt die Quinte als Powerchord, auch mit Oktavverdopplung', () => {
    const c = detectChord([48, 55], spell)!;
    expect(c).toMatchObject({ symbol: 'C5', quality: 'power', rootPc: 0, pcs: [0, 7] });
    expect(c.dyad).toEqual({ shape: 'power', assumed: false });
    expect(detectChord([40, 47, 52], spell)?.symbol).toBe('E5');
    expect(detectChord([36, 67], spell)?.symbol).toBe('C5');
  });

  it.each([
    ['kleine Sekunde', 1],
    ['große Sekunde', 2],
    ['kleine Terz', 3],
    ['große Terz', 4],
    ['Quarte', 5],
    ['Tritonus ohne Tonart', 6],
    ['kleine Sexte', 8],
    ['große Sexte', 9],
    ['kleine Septime', 10],
    ['große Septime', 11],
  ])('deutet nichts hinein: %s', (_name, semitones) => {
    expect(detectChord([60, 60 + semitones], spell)).toBeNull();
    expect(detectChord([60, 72 + semitones], spell)).toBeNull();
  });

  it('liest den Tritonus als Leittöne der Dominante, die in der Tonart liegt', () => {
    const ctx = { dominantRoots: [7] };
    for (const pair of [
      [59, 65],
      [53, 59],
    ]) {
      const c = detectChord(pair, spell, ctx)!;
      expect(c).toMatchObject({ symbol: 'G7', quality: 'dom7', rootPc: 7 });
      expect(c.dyad).toEqual({ shape: 'guide', assumed: false });
    }
    // Leittöne einer fremden Dominante
    expect(detectChord([60, 66], spell, ctx)).toBeNull();
    // beide Deutungen möglich → nichts
    expect(detectChord([59, 65], spell, { dominantRoots: [7, 1] })).toBeNull();
  });

  it('nimmt einen vorgeschlagenen reduzierten Akkord nur bei genau seinen Tönen an', () => {
    const ctx = { expected: [dm7] };
    const c = detectChord([53, 60], spell, ctx)!;
    expect(c.symbol).toBe('Dm7');
    expect(c.dyad).toEqual({ shape: 'expected', assumed: true });
    expect(detectChord([41, 48], spell, ctx)?.symbol).toBe('Dm7');
    expect(detectChord([55, 62], spell, ctx)?.symbol).toBe('G5');
    // Umgekehrte Lage (Quarte) ist nicht der Vorschlag
    expect(detectChord([60, 65], spell, ctx)).toBeNull();
  });

  it('legt sich bei zwei passenden Vorschlägen nicht fest', () => {
    const third = { ...dm7, rootPc: 0, quality: 'maj', suffix: '', low: 60, high: 64 } as ExpectedDyad;
    const other = { ...third, rootPc: 9, quality: 'min', suffix: 'm' } as ExpectedDyad;
    expect(detectChord([60, 64], spell, { expected: [third] })?.symbol).toBe('C');
    expect(detectChord([60, 64], spell, { expected: [third, other] })).toBeNull();
  });

  it('lässt sich abschalten und betrifft die Analyse von Stücken nicht', () => {
    expect(detectChord([48, 55], spell, null)).toBeNull();
    expect(detectChordFromPcs([0, 7], 0, spell)).toBeNull();
    expect(detectChordFromPcs([0, 2, 4, 7], 0, spell)?.suffix).not.toBe('add9');
  });

  it('lässt sich umbenennen', () => {
    const c = detectChord([49, 56], spell)!;
    expect(respell(c, speller({ tonicPc: 9, mode: 'major' })).symbol).toBe('C#5');
    expect(respell(c, speller({ tonicPc: 8, mode: 'major' })).symbol).toBe('Db5');
  });
});
