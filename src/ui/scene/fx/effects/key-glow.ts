/**
 * Tasten leuchten von innen: ein Lichtverlauf von der Oberkante in die gedrückte Taste hinein.
 * Liegt in der Leuchtebene, damit der Bloom ihn über die Tastenränder ausstrahlen lässt.
 * Farbe = Notenfarbe der Taste (nicht das Effektschema), weil die Taste Information trägt.
 */
import { Container, Sprite, type Texture } from 'pixi.js';
import { BLACK_HEIGHT_RATIO } from '../../../canvas/keyboard-layout';
import { Pool } from '../../pool';
import type { SceneSize } from '../../types';
import type { EffectContext, SceneEffect } from './effect';

export class KeyGlow implements SceneEffect {
  private readonly layer = new Container();
  private readonly pool: Pool<Sprite>;
  private fallHeight = 0;
  private keyboardHeight = 0;

  constructor(parent: Container, ramp: Texture) {
    this.pool = new Pool(this.layer, () => {
      const s = new Sprite(ramp);
      s.blendMode = 'add';
      return s;
    });
    parent.addChild(this.layer);
  }

  resize(size: SceneSize): void {
    this.fallHeight = size.fallHeight;
    this.keyboardHeight = size.keyboardHeight;
  }

  update(ctx: EffectContext): void {
    const { frame, motion } = ctx;
    const kh = this.keyboardHeight;
    this.pool.begin();
    if (kh > 0) {
      const flicker = motion ? Math.floor(frame.nowMs / 45) % 2 === 0 : true;
      const gain = Math.min(1.3, 0.55 + 0.45 * ctx.fx.intensity);
      for (const l of frame.lights) {
        const k = frame.layout.byMidi[l.midi];
        if (!k) continue;
        const s = this.pool.next();
        const h = (k.black ? kh * BLACK_HEIGHT_RATIO : kh) * 0.9;
        s.x = k.x + (k.black ? 0 : 0.5);
        s.y = this.fallHeight;
        s.width = k.black ? k.w : k.w - 1;
        s.height = h;
        s.tint = l.color;
        s.alpha = gain * (l.wrong ? (flicker ? 0.7 : 0.15) : l.expected ? 0.18 : 0.3 + 0.45 * l.intensity);
      }
    }
    this.pool.end();
  }

  destroy(): void {
    this.layer.destroy({ children: true });
  }
}
