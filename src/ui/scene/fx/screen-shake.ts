/**
 * Bildwackeln nach dem „Trauma“-Modell: Stöße erhöhen das Trauma (0..1), es klingt linear ab,
 * der Ausschlag wächst quadratisch mit dem Trauma. Kleine Stöße bleiben so kaum sichtbar,
 * große wirken kräftig, und nichts schaukelt sich auf.
 * Rein rechnerisch (kein DOM): wohin verschoben wird, entscheidet der Aufrufer.
 */
import type { Vec2 } from './flow';

export interface ShakeOptions {
  /** Größter Ausschlag in px bei Trauma 1 */
  maxOffset: number;
  /** Abbau des Traumas pro Sekunde */
  recovery: number;
}

const DEFAULTS: ShakeOptions = { maxOffset: 7, recovery: 2.2 };

export class ScreenShake {
  private trauma = 0;
  private time = 0;
  private readonly opt: ShakeOptions;
  readonly offset: Vec2 = { x: 0, y: 0 };

  constructor(opt: Partial<ShakeOptions> = {}) {
    this.opt = { ...DEFAULTS, ...opt };
  }

  get level(): number {
    return this.trauma;
  }

  /** Stoß hinzufügen (0..1, wird bei 1 gedeckelt) */
  add(amount: number): void {
    this.trauma = Math.min(1, this.trauma + Math.max(0, amount));
  }

  /** Rechnet weiter und gibt den Ausschlag zurück */
  update(dtSec: number): Vec2 {
    const dt = Math.max(0, dtSec);
    this.trauma = Math.max(0, this.trauma - this.opt.recovery * dt);
    this.time += dt;
    const a = this.opt.maxOffset * this.trauma * this.trauma;
    if (a === 0) {
      this.offset.x = 0;
      this.offset.y = 0;
      return this.offset;
    }
    const t = this.time;
    // zwei überlagerte, nicht periodisch passende Schwingungen je Achse wirken wie Rauschen
    this.offset.x = a * (0.6 * Math.sin(t * 61) + 0.4 * Math.sin(t * 97 + 1.3));
    this.offset.y = a * (0.6 * Math.sin(t * 53 + 0.7) + 0.4 * Math.sin(t * 89 + 2.1));
    return this.offset;
  }

  reset(): void {
    this.trauma = 0;
    this.offset.x = 0;
    this.offset.y = 0;
  }
}
