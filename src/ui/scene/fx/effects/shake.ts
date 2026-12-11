/**
 * Bildwackeln bei Akkorden und sehr lauten Noten. Rechnet mit ScreenShake und gibt den Ausschlag an
 * einen Empfänger weiter (z. B. eine CSS-Verschiebung der ganzen Bühne samt Rauch und Text).
 */
import type { SceneSize } from '../../types';
import { ScreenShake } from '../screen-shake';
import type { EffectContext, SceneEffect } from './effect';

/** Ab dieser Anschlagstärke wackelt auch eine einzelne Note */
const SHAKE_VELOCITY = 0.92;

export class ShakeEffect implements SceneEffect {
  private readonly shake = new ScreenShake();
  private applied = false;

  constructor(private readonly apply: (x: number, y: number) => void) {}

  resize(_size: SceneSize): void {}

  update(ctx: EffectContext): void {
    if (!ctx.fx.shake || !ctx.motion) {
      this.rest();
      return;
    }
    for (const a of ctx.accents) {
      if (a.kind === 'chord') this.shake.add((0.35 + 0.35 * a.velocity) * ctx.fx.intensity);
      else if (a.velocity >= SHAKE_VELOCITY) this.shake.add(0.3 * ctx.fx.intensity);
    }
    const o = this.shake.update(ctx.frame.dt);
    if (this.shake.level > 0) {
      this.apply(o.x, o.y);
      this.applied = true;
    } else {
      this.rest();
    }
  }

  private rest(): void {
    this.shake.reset();
    if (!this.applied) return;
    this.apply(0, 0);
    this.applied = false;
  }

  destroy(): void {
    this.rest();
  }
}
