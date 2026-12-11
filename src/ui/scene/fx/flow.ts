/**
 * Strömung der Bühne: gemeinsame Abstraktionen für alles, was Anschläge in Bewegung übersetzt.
 *
 * Getrennte, schmale Schnittstellen (Interface Segregation):
 *   FlowSink   – nimmt Impulse entgegen (GPU-Flüssigkeit, CPU-Strömungsfeld)
 *   FlowField  – liefert die Strömung an einem Punkt (für Funken, die mitwirbeln)
 *   Steppable  – rechnet einen Zeitschritt weiter
 * Funken und Flüssigkeit kennen nur diese Abstraktionen, nicht einander (Dependency Inversion).
 *
 * Alle Koordinaten in CSS-Pixeln des Notenbereichs (y nach unten, 0 = oberer Rand),
 * Geschwindigkeiten in px/s.
 */

/** Ein Impuls: schiebt Strömung an und bringt Farbe ein */
export interface Splat {
  x: number;
  y: number;
  /** Geschwindigkeit, die an der Stelle hinzukommt (px/s; dy < 0 = nach oben) */
  dx: number;
  dy: number;
  /** Radius in px (bei diesem Abstand ist der Impuls auf 1/e abgefallen) */
  radius: number;
  /** Farbe des eingebrachten Rauchs als 0xRRGGBB */
  color: number;
  /** Menge des Rauchs (0 = nur Bewegung, 1 = kräftig, darüber wird weich begrenzt) */
  amount: number;
}

export interface FlowSink {
  /** `s` wird vom Absender wiederverwendet: kopieren, wenn es über den Aufruf hinaus gebraucht wird */
  splat(s: Splat): void;
}

export interface FlowField {
  /** Schreibt die Strömung an (x, y) in `out` und gibt `out` zurück (keine Objekte pro Abfrage) */
  sample(x: number, y: number, out: Vec2): Vec2;
}

export interface Steppable {
  step(dtSec: number): void;
}

export interface Vec2 {
  x: number;
  y: number;
}

/** Null Object: keine Strömung, schluckt Impulse (Effekte aus oder nicht unterstützt) */
export const NullFlow: FlowSink & FlowField & Steppable = {
  splat: () => {},
  sample: (_x, _y, out) => {
    out.x = 0;
    out.y = 0;
    return out;
  },
  step: () => {},
};

/** Composite: verteilt jeden Impuls an mehrere Empfänger (z. B. GPU-Flüssigkeit und CPU-Feld) */
export class FlowBroadcast implements FlowSink {
  private readonly sinks: FlowSink[] = [];

  add(sink: FlowSink): this {
    if (!this.sinks.includes(sink)) this.sinks.push(sink);
    return this;
  }

  remove(sink: FlowSink): this {
    const i = this.sinks.indexOf(sink);
    if (i >= 0) this.sinks.splice(i, 1);
    return this;
  }

  get size(): number {
    return this.sinks.length;
  }

  splat(s: Splat): void {
    for (const sink of this.sinks) sink.splat(s);
  }
}
