// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { QUALITY } from '../quality';
import type { FxEvent } from '../types';
import { FlowBroadcast, NullFlow, type FlowSink, type Splat } from './flow';
import { FlowDriver, SPLAT_STYLES, WRONG_SMOKE } from './flow-driver';
import { FlowSystem, type FluidSurface } from './flow-system';
import { gridSize } from './fluid/webgl-fluid';
import { GridFlowField } from './grid-flow-field';

/** Merkt sich Kopien aller Impulse */
class Recorder implements FlowSink {
  readonly splats: Splat[] = [];
  splat(s: Splat): void {
    this.splats.push({ ...s });
  }
}

const layout = { byMidi: [] as ({ x: number; w: number } | undefined)[] };
layout.byMidi[60] = { x: 100, w: 20 };
layout.byMidi[64] = { x: 160, w: 20 };

const ev = (kind: FxEvent['kind'], midi = 60, velocity = 0.8): FxEvent => ({
  kind,
  midi,
  velocity,
  strength: 1,
  color: 0x3366ff,
});

describe('Strömung: Grundbausteine', () => {
  it('NullFlow liefert keine Strömung und schluckt Impulse', () => {
    const out = { x: 5, y: 5 };
    expect(NullFlow.sample(10, 10, out)).toEqual({ x: 0, y: 0 });
    expect(() => NullFlow.splat({} as Splat)).not.toThrow();
  });

  it('FlowBroadcast verteilt an alle Empfänger, jeden nur einmal', () => {
    const a = new Recorder();
    const b = new Recorder();
    const bc = new FlowBroadcast().add(a).add(b).add(a);
    expect(bc.size).toBe(2);
    bc.splat({ x: 1, y: 2, dx: 0, dy: -1, radius: 3, color: 0, amount: 1 });
    expect(a.splats).toHaveLength(1);
    expect(b.splats).toHaveLength(1);
    bc.remove(a).splat({ x: 1, y: 2, dx: 0, dy: -1, radius: 3, color: 0, amount: 1 });
    expect(a.splats).toHaveLength(1);
    expect(b.splats).toHaveLength(2);
  });

  it('gridSize: kürzere Seite = Auflösung, Seitenverhältnis bleibt', () => {
    expect(gridSize(128, 1400, 700)).toEqual([256, 128]);
    expect(gridSize(128, 300, 600)).toEqual([128, 256]);
    expect(gridSize(64, 0, 0)).toEqual([64, 64]);
  });
});

describe('GridFlowField', () => {
  it('ein Impuls nach oben zieht in der Nähe nach oben, weit weg nicht', () => {
    const f = new GridFlowField({ cell: 10, swirl: 0 });
    f.resize(400, 300);
    f.splat({ x: 200, y: 280, dx: 0, dy: -500, radius: 30, color: 0, amount: 0 });
    const near = f.sample(200, 280, { x: 0, y: 0 });
    const far = f.sample(20, 20, { x: 0, y: 0 });
    expect(near.y).toBeLessThan(-300);
    expect(Math.abs(far.y)).toBeLessThan(1);
  });

  it('die Strömung klingt ab und wandert mit sich selbst nach oben', () => {
    const f = new GridFlowField({ cell: 10, swirl: 0, dissipation: 1 });
    f.resize(400, 300);
    f.splat({ x: 200, y: 250, dx: 0, dy: -600, radius: 25, color: 0, amount: 0 });
    const before = f.sample(200, 250, { x: 0, y: 0 }).y;
    for (let i = 0; i < 6; i++) f.step(1 / 60);
    const above = f.sample(200, 190, { x: 0, y: 0 }).y;
    expect(above).toBeLessThan(-50);
    for (let i = 0; i < 600; i++) f.step(1 / 60);
    expect(Math.abs(f.sample(200, 250, { x: 0, y: 0 }).y)).toBeLessThan(Math.abs(before) * 0.01);
  });

  it('ohne Fläche ist das Feld ruhig und wirft nicht', () => {
    const f = new GridFlowField();
    expect(f.sample(1, 1, { x: 9, y: 9 })).toEqual({ x: 0, y: 0 });
    f.splat({ x: 0, y: 0, dx: 1, dy: 1, radius: 1, color: 0, amount: 0 });
    f.step(0.016);
  });
});

describe('FlowDriver', () => {
  it('Anschlag: Fontäne aus der Tastenmitte nach oben, kräftiger bei mehr Anschlag', () => {
    const rec = new Recorder();
    const d = new FlowDriver(rec, SPLAT_STYLES, () => 0.5);
    d.drive({ events: [ev('press', 60, 0.2), ev('press', 64, 1)], held: [], dt: 0, layout }, 300);
    expect(rec.splats).toHaveLength(2);
    const [soft, loud] = rec.splats as [Splat, Splat];
    expect(soft.x).toBe(110);
    expect(soft.y).toBeLessThan(300);
    expect(soft.dx).toBe(0);
    expect(soft.dy).toBeLessThan(0);
    expect(loud.dy).toBeLessThan(soft.dy);
    expect(loud.amount).toBeGreaterThan(soft.amount);
    expect(loud.radius).toBeGreaterThan(soft.radius);
    expect(soft.color).toBe(0x3366ff);
  });

  it('falsche Taste gibt roten Rauch, unbekannte Tasten werden ignoriert', () => {
    const rec = new Recorder();
    new FlowDriver(rec).drive({ events: [ev('wrong'), ev('hit', 30)], held: [], dt: 0, layout }, 300);
    expect(rec.splats).toHaveLength(1);
    expect(rec.splats[0]!.color).toBe(WRONG_SMOKE);
  });

  it('gehaltene Noten strömen proportional zur Frame-Dauer', () => {
    const rec = new Recorder();
    const d = new FlowDriver(rec, SPLAT_STYLES, () => 0.5);
    const held = [{ midi: 60, color: 0xff0000 }];
    d.drive({ events: [], held, dt: 1 / 60, layout }, 300);
    d.drive({ events: [], held, dt: 1 / 30, layout }, 300);
    d.drive({ events: [], held, dt: 0, layout }, 300);
    expect(rec.splats).toHaveLength(2);
    expect(rec.splats[1]!.dy).toBeCloseTo(rec.splats[0]!.dy * 2);
    expect(rec.splats[1]!.amount).toBeCloseTo(rec.splats[0]!.amount * 2);
  });
});

/** Ersatz für die GPU-Flüssigkeit */
class FakeFluid extends Recorder implements FluidSurface {
  steps = 0;
  renders = 0;
  destroyed = false;
  size: [number, number] = [0, 0];
  constructor(readonly canvas: HTMLCanvasElement) {
    super();
  }
  step(): void {
    this.steps++;
  }
  resize(w: number, h: number): void {
    this.size = [w, h];
  }
  render(): void {
    this.renders++;
  }
  destroy(): void {
    this.destroyed = true;
  }
}

describe('FlowSystem (Facade)', () => {
  const setup = (supported = true) => {
    const made: FakeFluid[] = [];
    const sys = new FlowSystem((canvas) => {
      if (!supported) return null;
      const f = new FakeFluid(canvas);
      made.push(f);
      return f;
    });
    const host = document.createElement('div');
    const overlay = document.createElement('canvas');
    host.append(overlay);
    sys.mount(host, overlay);
    sys.resize(800, 400);
    return { sys, host, overlay, made };
  };
  const input = { events: [ev('press')], held: [], dt: 1 / 60, layout };

  it('legt den Rauch-Canvas unter der Textebene an und füttert ihn', () => {
    const { sys, host, overlay, made } = setup();
    sys.configure({ enabled: true, fluid: { simRes: 64 } });
    expect(made).toHaveLength(1);
    expect(host.firstElementChild?.className).toBe('scene-fluid');
    expect(host.lastElementChild).toBe(overlay);
    expect(made[0]!.size).toEqual([800, 400]);
    sys.update(input);
    sys.render();
    expect(made[0]!.splats).toHaveLength(1);
    expect(made[0]!.steps).toBe(1);
    expect(made[0]!.renders).toBe(1);
    expect(sys.field).not.toBe(NullFlow);
  });

  it('gleiche Einstellung = gleiche Flüssigkeit; andere oder aus = neu bzw. weg', () => {
    const { sys, host, made } = setup();
    sys.configure({ enabled: true, fluid: { simRes: 64 } });
    sys.configure({ enabled: true, fluid: { simRes: 64 } });
    expect(made).toHaveLength(1);
    sys.configure({ enabled: true, fluid: { simRes: 96 } });
    expect(made).toHaveLength(2);
    expect(made[0]!.destroyed).toBe(true);
    sys.configure({ enabled: true, fluid: false });
    expect(made[1]!.destroyed).toBe(true);
    expect(sys.hasFluid).toBe(false);
    expect(host.querySelector('.scene-fluid')).toBeNull();
    // ohne Rauch strömt das CPU-Feld weiter (Funken wirbeln trotzdem)
    expect(sys.field).not.toBe(NullFlow);
  });

  it('aus (reduzierte Bewegung): keine Strömung, kein Rauch', () => {
    const { sys, made } = setup();
    sys.configure({ enabled: false, fluid: { simRes: 64 } });
    expect(made).toHaveLength(0);
    expect(sys.field).toBe(NullFlow);
    expect(() => sys.update(input)).not.toThrow();
  });

  it('ohne Unterstützung bleibt kein Canvas zurück', () => {
    const { sys, host } = setup(false);
    sys.configure({ enabled: true, fluid: { simRes: 64 } });
    expect(sys.hasFluid).toBe(false);
    expect(host.querySelector('.scene-fluid')).toBeNull();
  });

  it('Qualität „Niedrig“ ohne Rauch, „Mittel“ und „Hoch“ mit', () => {
    expect(QUALITY.low.fluid).toBe(false);
    expect(QUALITY.medium.fluid).not.toBe(false);
    expect(QUALITY.high.fluid).not.toBe(false);
  });
});
