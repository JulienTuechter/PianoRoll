/**
 * Erkennt musikalische Akzente in den Anschlägen: besonders laute Noten und Akkorde.
 * Darauf reagieren die großen Effekte (Schockwelle, Bildwackeln, breite Rauchfontäne).
 *
 * Ein Akkord sind mindestens CHORD_SIZE Anschläge innerhalb von CHORD_WINDOW_MS, auch über mehrere
 * Frames verteilt (MIDI-Akkorde kommen selten im selben Frame an). Pro Akkord gibt es genau einen Akzent.
 */
import type { FxEvent } from '../types';

export interface Accent {
  kind: 'loud' | 'chord';
  /** Beteiligte Tasten (bei „loud“ genau eine) */
  midis: number[];
  /** Mittlere Anschlagstärke 0..1 */
  velocity: number;
  /** Farbe der ersten bzw. lautesten Note */
  color: number;
}

export const LOUD_VELOCITY = 0.8;
export const CHORD_SIZE = 3;
export const CHORD_WINDOW_MS = 70;
/** Nach einem Akkord: so lange zählen weitere Anschläge zum selben Akkord */
const CHORD_COOLDOWN_MS = 160;

interface Onset {
  t: number;
  midi: number;
  velocity: number;
  color: number;
}

export class AccentDetector {
  private readonly recent: Onset[] = [];
  private lastChordMs = -Infinity;
  private readonly out: Accent[] = [];

  /** Liefert die Akzente dieses Frames (das Array wird beim nächsten Aufruf wiederverwendet) */
  detect(events: readonly FxEvent[], nowMs: number): readonly Accent[] {
    this.out.length = 0;
    while (this.recent.length && nowMs - this.recent[0]!.t > CHORD_WINDOW_MS) this.recent.shift();

    for (const e of events) {
      if (e.kind === 'wrong') continue;
      if (e.velocity >= LOUD_VELOCITY)
        this.out.push({ kind: 'loud', midis: [e.midi], velocity: e.velocity, color: e.color });
      this.recent.push({ t: nowMs, midi: e.midi, velocity: e.velocity, color: e.color });
    }

    if (this.recent.length >= CHORD_SIZE && nowMs - this.lastChordMs > CHORD_COOLDOWN_MS) {
      this.lastChordMs = nowMs;
      const loudest = this.recent.reduce((a, b) => (b.velocity > a.velocity ? b : a));
      this.out.push({
        kind: 'chord',
        midis: this.recent.map((o) => o.midi),
        velocity: this.recent.reduce((s, o) => s + o.velocity, 0) / this.recent.length,
        color: loudest.color,
      });
    }
    return this.out;
  }

  reset(): void {
    this.recent.length = 0;
    this.lastChordMs = -Infinity;
    this.out.length = 0;
  }
}
