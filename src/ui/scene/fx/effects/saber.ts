/**
 * Lichtstreifen über den Tasten (Treffer-Linie): glüht im Farbschema, zuckt leicht, flammt bei
 * Anschlägen und Akkorden auf und färbt sich über gehaltenen Noten lokal in deren Farbe.
 * Beim Warten auf die richtige Taste pulsiert er hell.
 */
import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { mix } from '../../colors';
import { Pool } from '../../pool';
import type { SceneSize } from '../../types';
import { keyCenter, type EffectContext, type SceneEffect } from './effect';

export interface SaberTextures {
  /** Symmetrischer vertikaler Verlauf (Lichtband) */
  band: Texture;
  /** Runder Lichtfleck (lokale Glut) */
  glow: Texture;
}

export class Saber implements SceneEffect {
  private readonly layer = new Container();
  private readonly band = new Sprite();
  private readonly core = new Graphics();
  private readonly hot: Pool<Sprite>;
  private boost = 0;
  private lastColor = 0xffffff;
  private width = 0;
  private fallHeight = 0;

  constructor(
    parent: Container,
    tex: SaberTextures,
    /** Farbe beim Warten (pulsiert hinein) */
    private readonly waitColor: number,
    private readonly coreColor: number,
  ) {
    this.band.texture = tex.band;
    this.band.anchor.set(0, 0.5);
    this.band.blendMode = 'add';
    const hotLayer = new Container();
    this.hot = new Pool(hotLayer, () => {
      const s = new Sprite(tex.glow);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      return s;
    });
    this.layer.addChild(this.band, hotLayer, this.core);
    parent.addChild(this.layer);
  }

  resize(size: SceneSize): void {
    this.width = size.width;
    this.fallHeight = size.fallHeight;
    this.band.width = size.width;
    this.band.height = 36;
    this.band.y = size.fallHeight;
    this.core.clear().rect(0, -1, size.width, 2).fill(0xffffff);
    this.core.y = size.fallHeight;
    this.layer.visible = size.fallHeight > 0;
  }

  update(ctx: EffectContext): void {
    if (this.fallHeight <= 0) return;
    const { frame, motion, palette, fx } = ctx;
    const t = frame.nowMs / 1000;

    for (const e of ctx.events) {
      if (e.kind === 'wrong') continue;
      this.boost += e.kind === 'hit' ? 0.35 * e.strength : 0.12;
      this.lastColor = e.color;
    }
    for (const a of ctx.accents) this.boost += a.kind === 'chord' ? 0.6 : 0.25;
    this.boost = Math.min(1, this.boost) * Math.exp(-4 * frame.dt);

    const waiting = frame.falling.kind === 'song' && frame.falling.frame.waiting;
    const flick = motion
      ? 0.9 + 0.06 * Math.sin(t * 37) * Math.sin(t * 13.7) + 0.04 * (Math.random() - 0.5)
      : 1;
    const waitPulse = waiting ? (motion ? 0.5 + 0.5 * Math.sin(t * Math.PI * 1.6) : 0.7) : 0;
    const base = mix(palette.saber, this.lastColor, 0.45 * this.boost);
    const gain = 0.6 + 0.4 * Math.min(1.5, fx.intensity);

    this.band.tint = waiting ? mix(base, this.waitColor, 0.5 * waitPulse) : base;
    this.band.alpha = Math.min(1, (0.42 + 0.5 * this.boost + 0.25 * waitPulse) * flick * gain);
    this.band.height = 36 * (1 + 0.6 * this.boost);
    this.band.y = this.fallHeight + (motion ? (Math.random() - 0.5) * 0.8 : 0);

    this.core.tint = mix(this.coreColor, 0xffffff, 0.6 * this.boost);
    this.core.alpha = Math.min(1, 0.85 + 0.15 * flick + 0.2 * this.boost);
    this.core.scale.y = 1 + 1.2 * this.boost;

    // lokale Glut über gehaltenen Noten, in deren Effektfarbe
    this.hot.begin();
    const ww = frame.layout.whiteWidth;
    for (const h of ctx.held) {
      const x = keyCenter(frame, h.midi);
      if (x === undefined || x < 0 || x > this.width) continue;
      const s = this.hot.next();
      s.x = x;
      s.y = this.fallHeight;
      s.width = ww * 7;
      s.height = 22;
      s.tint = h.color;
      s.alpha = Math.min(1, 0.6 * gain * flick);
    }
    this.hot.end();
  }

  destroy(): void {
    this.layer.destroy({ children: true });
  }
}
