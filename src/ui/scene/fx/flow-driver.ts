/**
 * Übersetzt das musikalische Geschehen eines Frames in Strömungs-Impulse:
 * Anschläge stoßen eine Fontäne aus der Taste nach oben, gehaltene Noten strömen sanft weiter.
 *
 * Wie ein Ereignis aussieht, legt je Art eine Strategie fest (SplatStyle); der Treiber selbst kennt nur
 * den Empfänger (FlowSink), nicht ob dahinter GPU-Flüssigkeit, CPU-Feld oder beides steckt.
 */
import type { FxEvent, HeldNote } from '../types';
import type { Accent } from './accents';
import type { FlowSink, Splat } from './flow';

/** Rot für falsche Tasten (wie das Tastenflackern) */
export const WRONG_SMOKE = 0xff3b30;

/** Das Nötigste aus dem Tastenlayout: Mitte und Breite einer Taste */
export interface KeyGeometry {
  byMidi: readonly ({ x: number; w: number } | undefined)[];
}

export interface FlowInput {
  events: readonly FxEvent[];
  held: readonly HeldNote[];
  dt: number;
  layout: KeyGeometry;
  /** Laute Noten und Akkorde: zusätzlicher kräftiger Stoß */
  accents?: readonly Accent[];
  /** Effektstärke (1 = normal), skaliert die Rauchmenge */
  intensity?: number;
}

/** Strategie: Form eines Impulses für eine Ereignisart (ohne Ort und Zufallsstreuung) */
export interface SplatStyle {
  /** Aufwärtsgeschwindigkeit in px/s (positiv) */
  lift(e: FxEvent): number;
  /** Radius als Vielfaches der Tastenbreite */
  radius(e: FxEvent): number;
  amount(e: FxEvent): number;
  color(e: FxEvent): number;
}

const noteColor = (e: FxEvent) => e.color;

export const SPLAT_STYLES: Record<FxEvent['kind'], SplatStyle> = {
  hit: {
    lift: (e) => (520 + 900 * e.velocity) * (0.7 + 0.3 * e.strength),
    radius: (e) => 1.1 + 0.6 * e.velocity,
    amount: (e) => (0.25 + 0.45 * e.velocity) * (0.6 + 0.4 * e.strength),
    color: noteColor,
  },
  press: {
    lift: (e) => 420 + 800 * e.velocity,
    radius: (e) => 1 + 0.5 * e.velocity,
    amount: (e) => 0.22 + 0.4 * e.velocity,
    color: noteColor,
  },
  impact: {
    lift: (e) => 360 + 500 * e.velocity,
    radius: () => 0.9,
    amount: (e) => 0.15 + 0.25 * e.velocity,
    color: noteColor,
  },
  wrong: {
    lift: () => 260,
    radius: () => 0.9,
    amount: () => 0.2,
    color: () => WRONG_SMOKE,
  },
};

/** Gehaltene Note: Beschleunigung (px/s²) und Rauch pro Sekunde */
const HELD_ACCEL = 1100;
const HELD_AMOUNT = 0.6;
/** Seitliche Streuung eines Anschlags (px/s), damit benachbarte Fontänen ineinander wirbeln */
const JITTER = 120;

export class FlowDriver {
  private readonly s: Splat = { x: 0, y: 0, dx: 0, dy: 0, radius: 0, color: 0, amount: 0 };

  constructor(
    private readonly sink: FlowSink,
    private readonly styles: Record<FxEvent['kind'], SplatStyle> = SPLAT_STYLES,
    private readonly rand: () => number = Math.random,
  ) {}

  /** `originY`: Höhe der Treffer-Linie (Unterkante des Notenbereichs) */
  drive(input: FlowInput, originY: number): void {
    const y = originY - 2;
    const gain = input.intensity ?? 1;
    for (const e of input.events) {
      const k = input.layout.byMidi[e.midi];
      if (!k) continue;
      const style = this.styles[e.kind];
      this.emit(
        k.x + k.w / 2,
        y,
        (this.rand() - 0.5) * JITTER * (0.5 + e.velocity),
        -style.lift(e),
        k.w * style.radius(e),
        style.color(e),
        style.amount(e) * gain,
      );
    }
    for (const a of input.accents ?? []) this.accent(a, input.layout, y, gain);
    const dt = Math.max(0, input.dt);
    if (dt === 0) return;
    for (const h of input.held) {
      const k = input.layout.byMidi[h.midi];
      if (!k) continue;
      this.emit(
        k.x + k.w / 2,
        y,
        (this.rand() - 0.5) * JITTER * 4 * dt,
        -HELD_ACCEL * dt,
        k.w * 0.7,
        h.color,
        HELD_AMOUNT * dt * gain,
      );
    }
  }

  /**
   * Akkord: breite Fontäne über der ganzen Tastengruppe. Laute Note: nur ein kräftiger Stoß
   * (Bewegung ohne zusätzlichen Rauch), der den vorhandenen Rauch auseinandertreibt.
   */
  private accent(a: Accent, layout: KeyGeometry, y: number, gain: number): void {
    let lo = Infinity;
    let hi = -Infinity;
    for (const m of a.midis) {
      const k = layout.byMidi[m];
      if (!k) continue;
      lo = Math.min(lo, k.x);
      hi = Math.max(hi, k.x + k.w);
    }
    if (lo > hi) return;
    const x = (lo + hi) / 2;
    if (a.kind === 'chord') {
      const half = (hi - lo) / 2;
      this.emit(x, y, 0, -(700 + 700 * a.velocity), half + 30, a.color, (0.25 + 0.35 * a.velocity) * gain);
    } else {
      this.emit(x, y, 0, -(900 + 600 * a.velocity), (hi - lo) * 2.2, a.color, 0);
    }
  }

  /** Ein wiederverwendetes Splat-Objekt: Empfänger dürfen es nicht aufbewahren */
  private emit(x: number, y: number, dx: number, dy: number, radius: number, color: number, amount: number) {
    const s = this.s;
    s.x = x;
    s.y = y;
    s.dx = dx;
    s.dy = dy;
    s.radius = radius;
    s.color = color;
    s.amount = amount;
    this.sink.splat(s);
  }
}
