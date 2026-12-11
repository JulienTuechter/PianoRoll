/**
 * Schockwelle bei lauten Noten und Akkorden: ein leuchtender Ring läuft von der Taste aus, und
 * (ab Qualität „Mittel“) verzerrt eine Druckwelle das Bild darunter.
 * Die Verzerrung ist ein Vollbild-Filter pro Welle und daher auf wenige gleichzeitige Wellen begrenzt.
 */
import { Container, Rectangle, Sprite, type Texture } from 'pixi.js';
import { ShockwaveFilter } from 'pixi-filters';
import type { SceneSize } from '../../types';
import { spanOf, type EffectContext, type SceneEffect } from './effect';

interface Wave {
  x: number;
  y: number;
  t: number;
  duration: number;
  maxR: number;
  strength: number;
  sprite: Sprite;
  filter: ShockwaveFilter | null;
}

/** Ring der (Kuppel-)Textur liegt bei 85 % des Radius */
const RING_AT = 0.85;

export class Shockwaves implements SceneEffect {
  private readonly layer = new Container();
  private readonly waves: Wave[] = [];
  private readonly spareSprites: Sprite[] = [];
  private readonly spareFilters: ShockwaveFilter[] = [];
  private filtersInUse = 0;

  constructor(
    parent: Container,
    /** Container, der verzerrt wird (die ganze Bühne) */
    private readonly distortTarget: Container,
    private readonly ring: Texture,
  ) {
    this.layer.blendMode = 'add';
    parent.addChild(this.layer);
  }

  resize(size: SceneSize): void {
    this.distortTarget.filterArea = new Rectangle(
      0,
      0,
      Math.max(1, size.width),
      Math.max(1, size.fallHeight + size.keyboardHeight),
    );
  }

  update(ctx: EffectContext): void {
    if (!ctx.fx.shockwave || !ctx.motion || ctx.size.fallHeight <= 0) {
      this.clear();
      return;
    }
    const fh = ctx.size.fallHeight;
    for (const a of ctx.accents) {
      const span = spanOf(ctx.frame, a.midis);
      if (!span) continue;
      const chord = a.kind === 'chord';
      this.spawn(ctx, {
        x: span.x,
        y: fh,
        maxR: (chord ? 300 + span.half * 1.5 : 170) * (0.7 + 0.5 * a.velocity),
        duration: chord ? 0.75 : 0.5,
        strength: (chord ? 1 : 0.65) * (0.6 + 0.4 * a.velocity) * ctx.fx.intensity,
        color: ctx.palette.color(a.color, a.midis[0]!, a.velocity, ctx.frame.nowMs / 1000),
      });
    }

    const dt = ctx.frame.dt;
    let changed = false;
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i]!;
      w.t += dt;
      const p = w.t / w.duration;
      if (p >= 1) {
        this.release(w);
        this.waves.splice(i, 1);
        changed = true;
        continue;
      }
      const ease = 1 - (1 - p) ** 3;
      const r = Math.max(1, w.maxR * ease);
      w.sprite.width = (2 * r) / RING_AT;
      w.sprite.height = r / RING_AT;
      w.sprite.alpha = 0.45 * Math.min(1, w.strength) * (1 - p) ** 2;
      if (w.filter) {
        w.filter.time = w.t;
        w.filter.amplitude = 14 * w.strength * (1 - p);
      }
    }
    if (changed) this.syncFilters();
  }

  private spawn(
    ctx: EffectContext,
    o: { x: number; y: number; maxR: number; duration: number; strength: number; color: number },
  ): void {
    const max = ctx.quality.maxShockwaves;
    if (max <= 0) return;
    // zu viele Wellen: die älteste weicht
    if (this.waves.length >= max) {
      this.release(this.waves.shift()!);
    }
    const sprite = this.spareSprites.pop() ?? this.makeSprite();
    sprite.visible = true;
    sprite.x = o.x;
    sprite.y = o.y;
    sprite.tint = o.color;
    sprite.width = sprite.height = 1;

    let filter: ShockwaveFilter | null = null;
    if (ctx.quality.distortion && this.filtersInUse < ctx.quality.maxDistortions) {
      filter = this.spareFilters.pop() ?? new ShockwaveFilter();
      filter.resolution = ctx.size.dpr;
      filter.center = { x: o.x, y: o.y };
      filter.speed = o.maxR / o.duration;
      filter.radius = o.maxR;
      filter.wavelength = 90;
      filter.brightness = 1.08;
      filter.time = 0;
      filter.amplitude = 0;
      this.filtersInUse++;
    }
    this.waves.push({ ...o, t: 0, sprite, filter });
    this.syncFilters();
  }

  private makeSprite(): Sprite {
    const s = new Sprite(this.ring);
    s.anchor.set(0.5, 1);
    s.blendMode = 'add';
    this.layer.addChild(s);
    return s;
  }

  private release(w: Wave): void {
    w.sprite.visible = false;
    this.spareSprites.push(w.sprite);
    if (w.filter) {
      this.spareFilters.push(w.filter);
      this.filtersInUse--;
      w.filter = null;
    }
  }

  /** Filterliste der Bühne an die laufenden Wellen anpassen (nur bei Änderungen) */
  private syncFilters(): void {
    const list: ShockwaveFilter[] = [];
    for (const w of this.waves) if (w.filter) list.push(w.filter);
    this.distortTarget.filters = list.length ? list : null;
  }

  private clear(): void {
    if (this.waves.length === 0) return;
    for (const w of this.waves) this.release(w);
    this.waves.length = 0;
    this.syncFilters();
  }

  destroy(): void {
    this.clear();
    this.distortTarget.filters = null;
    for (const f of this.spareFilters) f.destroy();
    this.spareFilters.length = 0;
    this.layer.destroy({ children: true });
  }
}
