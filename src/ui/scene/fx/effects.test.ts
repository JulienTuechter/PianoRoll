import { describe, expect, it } from 'vitest';
import { FX_SCHEMES } from '../../store/settings';
import type { FxEvent } from '../types';
import { AccentDetector, CHORD_WINDOW_MS, LOUD_VELOCITY } from './accents';
import type { FlowSink, Splat } from './flow';
import { FlowDriver } from './flow-driver';
import { EffectColorizer, paletteFor } from './palette';
import { ScreenShake } from './screen-shake';

const ev = (midi: number, velocity = 0.6, kind: FxEvent['kind'] = 'press', color = 0x112233): FxEvent => ({
  kind,
  midi,
  velocity,
  strength: 1,
  color,
});

describe('AccentDetector', () => {
  it('meldet laute Noten einzeln, leise nicht', () => {
    const d = new AccentDetector();
    const a = d.detect([ev(60, LOUD_VELOCITY), ev(62, 0.3)], 0);
    expect(a.map((x) => x.kind)).toEqual(['loud']);
    expect(a[0]!.midis).toEqual([60]);
  });

  it('erkennt einen Akkord auch über mehrere Frames, aber nur einmal', () => {
    const d = new AccentDetector();
    expect(d.detect([ev(60)], 0)).toHaveLength(0);
    expect(d.detect([ev(64)], 16)).toHaveLength(0);
    const a = d.detect([ev(67, 0.9, 'press', 0xff0000)], 32);
    const chord = a.find((x) => x.kind === 'chord')!;
    expect(chord.midis).toEqual([60, 64, 67]);
    expect(chord.color).toBe(0xff0000);
    expect(chord.velocity).toBeCloseTo((0.6 + 0.6 + 0.9) / 3);
    // vierte Note desselben Akkords: kein zweiter Akzent
    expect(d.detect([ev(72)], 48).some((x) => x.kind === 'chord')).toBe(false);
  });

  it('zu weit auseinander ist kein Akkord; falsche Tasten zählen nicht', () => {
    const d = new AccentDetector();
    d.detect([ev(60)], 0);
    d.detect([ev(64)], CHORD_WINDOW_MS + 10);
    expect(d.detect([ev(67)], 2 * CHORD_WINDOW_MS + 20)).toHaveLength(0);
    const w = new AccentDetector();
    expect(w.detect([ev(60, 1, 'wrong'), ev(61, 1, 'wrong'), ev(62, 1, 'wrong')], 0)).toHaveLength(0);
  });
});

describe('Farbschemata', () => {
  it('jedes Schema liefert gültige Farben; „notes“ übernimmt die Notenfarbe', () => {
    for (const id of FX_SCHEMES) {
      const p = paletteFor(id);
      expect(p.id).toBe(id);
      for (const m of [21, 60, 108])
        for (const v of [0, 0.5, 1]) {
          const c = p.color(0x123456, m, v, 3.7);
          expect(Number.isInteger(c) && c >= 0 && c <= 0xffffff).toBe(true);
        }
    }
    expect(paletteFor('notes').color(0x123456, 60, 0.5, 0)).toBe(0x123456);
  });

  it('Feuer: lauter = heller', () => {
    const fire = paletteFor('fire');
    const lum = (c: number) => ((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255);
    expect(lum(fire.color(0, 60, 1, 0))).toBeGreaterThan(lum(fire.color(0, 60, 0, 0)));
  });

  it('EffectColorizer färbt um, lässt falsche Tasten rot und verändert die Quelle nicht', () => {
    const c = new EffectColorizer();
    const src = [ev(60, 0.5), ev(61, 0.5, 'wrong', 0xff3b30)];
    expect(c.events(src, paletteFor('notes'), 0)).toBe(src);
    const out = c.events(src, paletteFor('ocean'), 0);
    expect(out[0]!.color).not.toBe(0x112233);
    expect(out[1]!.color).toBe(0xff3b30);
    expect(src[0]!.color).toBe(0x112233);
    // wiederverwendet: gleiche Objekte im nächsten Frame
    const again = c.events([ev(62)], paletteFor('ocean'), 0);
    expect(again).toHaveLength(1);
    expect(again[0]).toBe(out[0]);
    const held = c.held([{ midi: 60, color: 1 }], paletteFor('pastel'), 0);
    expect(held[0]!.color).toBe(paletteFor('pastel').color(1, 60, 0.6, 0));
  });
});

describe('ScreenShake', () => {
  it('Stoß wackelt, klingt ab und kommt zur Ruhe', () => {
    const s = new ScreenShake({ maxOffset: 10, recovery: 2 });
    s.add(1);
    let max = 0;
    for (let i = 0; i < 10; i++) {
      const o = s.update(1 / 60);
      max = Math.max(max, Math.hypot(o.x, o.y));
    }
    expect(max).toBeGreaterThan(1);
    for (let i = 0; i < 120; i++) s.update(1 / 60);
    expect(s.level).toBe(0);
    expect(s.offset).toEqual({ x: 0, y: 0 });
  });

  it('Trauma ist auf 1 begrenzt, kleine Stöße wirken quadratisch schwächer', () => {
    const s = new ScreenShake({ maxOffset: 10 });
    s.add(5);
    expect(s.level).toBe(1);
    s.reset();
    s.add(0.2);
    for (let i = 0; i < 30; i++) {
      const o = s.update(0.001);
      expect(Math.hypot(o.x, o.y)).toBeLessThanOrEqual(10 * 0.2 * 0.2 + 1e-9);
    }
  });
});

describe('FlowDriver: Akzente', () => {
  class Rec implements FlowSink {
    splats: Splat[] = [];
    splat(s: Splat) {
      this.splats.push({ ...s });
    }
  }
  const layout = { byMidi: [] as ({ x: number; w: number } | undefined)[] };
  layout.byMidi[60] = { x: 100, w: 20 };
  layout.byMidi[67] = { x: 200, w: 20 };

  it('Akkord: breite Fontäne über die Gruppe; laut: Stoß ohne Rauch; Stärke skaliert den Rauch', () => {
    const rec = new Rec();
    const d = new FlowDriver(rec);
    d.drive(
      {
        events: [],
        held: [],
        dt: 0,
        layout,
        intensity: 0.5,
        accents: [
          { kind: 'chord', midis: [60, 67], velocity: 1, color: 0xabcdef },
          { kind: 'loud', midis: [67], velocity: 1, color: 0xabcdef },
        ],
      },
      300,
    );
    const [chord, loud] = rec.splats as [Splat, Splat];
    expect(chord.x).toBe(160);
    expect(chord.radius).toBeGreaterThanOrEqual(60);
    expect(chord.amount).toBeCloseTo(0.6 * 0.5);
    expect(loud.amount).toBe(0);
    expect(loud.dy).toBeLessThan(-1000);
  });
});
