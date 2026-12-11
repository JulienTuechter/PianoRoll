/**
 * WebGL-Bühne mit PixiJS 8. Wird per dynamischem Import nachgeladen (eigener Chunk).
 *
 * Ebenen von hinten nach vorn:
 *   Hintergrund (Bahnen, Taktstriche, Loop)  →  Klaviatur (Tastenkörper, leuchtende Tasten)
 *   →  Leuchtebene mit Bloom (Notenkapseln, Lichtschein, Tastenlicht, Treffer-Linie, Funken)
 *   →  2D-Ebene für Text und Zeichen (Notennamen, Taktnummern, ✓ ✗ ↑ ↓, Simulator-Buchstaben), scharf ohne Bloom.
 * Kein DOM pro Note: Kapseln, Lichter und Funken sind wiederverwendete Sprites aus Pools.
 */
import {
  Application,
  Container,
  Graphics,
  isWebGLSupported,
  NineSliceSprite,
  Rectangle,
  Sprite,
  Texture,
} from 'pixi.js';
import { AdvancedBloomFilter } from 'pixi-filters';
import { firstNoteIndexAtOrAfter } from '../../core/note-event-model/notes';
import { drawFallingLabels, drawRisingLabels, noteVisibility } from '../canvas/falling-notes-renderer';
import { BLACK_HEIGHT_RATIO, type KeyboardLayout } from '../canvas/keyboard-layout';
import { drawKeyboardAnnotations } from '../canvas/keyboard-renderer';
import { theme } from '../theme';
import { hexToNumber, mix } from './colors';
import { FlowSystem } from './fx/flow-system';
import { Sparks } from './fx/sparks';
import { AccentDetector, type Accent } from './fx/accents';
import { spanOf, type EffectContext, type SceneEffect } from './fx/effects/effect';
import { KeyGlow } from './fx/effects/key-glow';
import { Saber } from './fx/effects/saber';
import { ShakeEffect } from './fx/effects/shake';
import { Shockwaves } from './fx/effects/shockwaves';
import { EffectColorizer, paletteFor } from './fx/palette';
import { Pool } from './pool';
import {
  CAP,
  HALO,
  capsuleTexture,
  domeTexture,
  haloTexture,
  radialTexture,
  rampDownTexture,
  rampTexture,
} from './textures';
import { QUALITY, burstCount, burstLife, type QualityProfile } from './quality';
import type { FxEvent, HeldNote, NoteRenderer, SceneFrame, SceneSize } from './types';

const BG = hexToNumber(theme.bg);
const LANE_BLACK = hexToNumber(theme.laneBlack);
const LANE_LINE = hexToNumber(theme.laneLine);
const MEASURE_LINE = hexToNumber(theme.measureLine);
const LOOP_LINE = hexToNumber(theme.loop);
const IVORY = hexToNumber(theme.whiteKey);
const IVORY_SHADE = hexToNumber(theme.whiteKeyShade);
const EBONY = hexToNumber(theme.blackKey);
const EBONY_TOP = hexToNumber(theme.blackKeyTop);
const LINE_COLOR = hexToNumber(theme.nowLine);
const WAIT_GLOW = hexToNumber(theme.waitGlow);
const WRONG = 0xff3b30;

/** Tastenform mit unten abgerundeten Ecken */
function keyPath(g: Graphics, x: number, y: number, w: number, h: number, r: number): Graphics {
  return g
    .moveTo(x, y)
    .lineTo(x + w, y)
    .lineTo(x + w, y + h - r)
    .quadraticCurveTo(x + w, y + h, x + w - r, y + h)
    .lineTo(x + r, y + h)
    .quadraticCurveTo(x, y + h, x, y + h - r)
    .closePath();
}

export class PixiRenderer implements NoteRenderer {
  readonly kind = 'webgl' as const;

  static supported(): boolean {
    return isWebGLSupported();
  }

  private app: Application | null = null;
  private overlay: HTMLCanvasElement | null = null;
  private octx: CanvasRenderingContext2D | null = null;
  private size: SceneSize = { width: 0, fallHeight: 0, keyboardHeight: 0, dpr: 1 };

  // Ebenen
  private readonly lanes = new Graphics();
  private readonly dyn = new Graphics();
  private readonly keyboard = new Container();
  private readonly whiteBase = new Graphics();
  private readonly whiteLit = new Graphics();
  private readonly blackBase = new Graphics();
  private readonly blackLit = new Graphics();
  private readonly emissive = new Container();
  private readonly beamLayer = new Container();
  private readonly haloLayer = new Container();
  private readonly noteLayer = new Container();
  private readonly glowLayer = new Container();
  /** Ebene der zusätzlichen Effekte (Tastenlicht, Lichtstreifen, Schockwellen) */
  private readonly fxLayer = new Container();
  private readonly keyGlowLayer = new Container();

  // Texturen und Pools (in mount angelegt)
  private tex!: {
    capDown: Texture;
    capUp: Texture;
    halo: Texture;
    glow: Texture;
    spark: Texture;
    beam: Texture;
    band: Texture;
    ring: Texture;
    rampDown: Texture;
  };
  private notes!: Pool<NineSliceSprite>;
  private notesUp!: Pool<NineSliceSprite>;
  private halos!: Pool<NineSliceSprite>;
  private glows!: Pool<Sprite>;
  private beams!: Pool<Sprite>;
  private sparks: Sparks | null = null;
  private bloom: AdvancedBloomFilter | null = null;
  private quality: QualityProfile | null = null;
  /** Rauch und Strömung (Facade); Funken lesen die Strömung über `flow.field` */
  private readonly flow = new FlowSystem();
  private qualityKey = '';
  private host: HTMLElement | null = null;

  // Zustand der Effekte
  private effects: SceneEffect[] = [];
  private readonly accents = new AccentDetector();
  private readonly colorizer = new EffectColorizer();
  private readonly flashes: { midi: number; color: number; t: number; wrong: boolean }[] = [];
  private readonly streamAcc = new Map<number, number>();

  async mount(host: HTMLElement, size: SceneSize): Promise<void> {
    const app = new Application();
    await app.init({
      width: Math.max(1, size.width),
      height: Math.max(1, size.fallHeight + size.keyboardHeight),
      resolution: size.dpr,
      autoDensity: true,
      antialias: true,
      background: BG,
      preference: 'webgl',
      powerPreference: 'high-performance',
      autoStart: false,
      sharedTicker: false,
    });
    app.ticker.stop();
    this.app = app;
    app.canvas.classList.add('scene-canvas');
    app.canvas.setAttribute('aria-hidden', 'true');
    host.prepend(app.canvas);
    this.host = host;

    const overlay = document.createElement('canvas');
    overlay.className = 'scene-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    host.append(overlay);
    this.overlay = overlay;
    this.flow.mount(host, overlay);
    this.octx = overlay.getContext('2d');

    this.tex = {
      capDown: capsuleTexture(true),
      capUp: capsuleTexture(false),
      halo: haloTexture(),
      glow: radialTexture(128),
      spark: radialTexture(32, 0.25),
      beam: rampTexture(false),
      band: rampTexture(true),
      ring: domeTexture(512),
      rampDown: rampDownTexture(),
    };

    const nine = (texture: Texture, b: number, bv: number) => () => {
      const s = new NineSliceSprite({
        texture,
        leftWidth: b,
        rightWidth: b,
        topHeight: bv,
        bottomHeight: bv,
      });
      s.blendMode = 'add';
      return s;
    };
    const sprite = (texture: Texture, ax: number, ay: number) => () => {
      const s = new Sprite(texture);
      s.anchor.set(ax, ay);
      s.blendMode = 'add';
      return s;
    };
    this.halos = new Pool(this.haloLayer, nine(this.tex.halo, HALO.border, HALO.borderV));
    this.notes = new Pool(this.noteLayer, nine(this.tex.capDown, CAP.border, CAP.borderV));
    this.notesUp = new Pool(this.noteLayer, nine(this.tex.capUp, CAP.border, CAP.borderV));
    this.glows = new Pool(this.glowLayer, sprite(this.tex.glow, 0.5, 0.5));
    this.beams = new Pool(this.beamLayer, sprite(this.tex.beam, 0, 0));

    this.keyboard.addChild(this.whiteBase, this.whiteLit, this.blackBase, this.blackLit);
    this.emissive.addChild(
      this.keyGlowLayer,
      this.beamLayer,
      this.haloLayer,
      this.noteLayer,
      this.glowLayer,
      this.fxLayer,
    );
    app.stage.addChild(this.lanes, this.dyn, this.keyboard, this.emissive);

    // Weitere Effekte: eigenständige Klassen hinter einer Schnittstelle
    this.effects = [
      new KeyGlow(this.keyGlowLayer, this.tex.rampDown),
      new Saber(this.fxLayer, { band: this.tex.band, glow: this.tex.glow }, WAIT_GLOW, LINE_COLOR),
      new Shockwaves(this.fxLayer, app.stage, this.tex.ring),
      new ShakeEffect((x, y) => {
        if (this.host) this.host.style.transform = x || y ? `translate3d(${x}px, ${y}px, 0)` : '';
      }),
    ];

    this.resize(size);
  }

  resize(size: SceneSize): void {
    this.size = size;
    const app = this.app;
    if (!app) return;
    const h = size.fallHeight + size.keyboardHeight;
    app.renderer.resolution = size.dpr;
    app.renderer.resize(Math.max(1, size.width), Math.max(1, h));
    if (this.overlay) {
      this.overlay.style.width = `${size.width}px`;
      this.overlay.style.height = `${h}px`;
      this.overlay.width = Math.max(1, Math.round(size.width * size.dpr));
      this.overlay.height = Math.max(1, Math.round(h * size.dpr));
    }
    this.flow.resize(size.width, size.fallHeight);
    const area = new Rectangle(0, 0, Math.max(1, size.width), Math.max(1, h));
    this.emissive.filterArea = area;
    if (this.sparks) this.sparks.container.boundsArea = area;
    this.keyboard.y = size.fallHeight;
    for (const e of this.effects) e.resize(size);
    this.layoutDirty = true;
  }

  private layoutDirty = true;
  private builtFor: KeyboardLayout | null = null;

  /** Statische Teile: Bahnen der schwarzen Tasten, Oktavlinien, Tastenkörper */
  private buildStatic(layout: KeyboardLayout): void {
    const { fallHeight: fh, keyboardHeight: kh } = this.size;
    this.lanes.clear();
    if (fh > 0) {
      for (const k of layout.blacks) this.lanes.rect(k.x, 0, k.w, fh).fill(LANE_BLACK);
      for (const k of layout.whites)
        if (k.midi % 12 === 0 || k.midi % 12 === 5)
          this.lanes.rect(Math.round(k.x), 0, 1, fh).fill(LANE_LINE);
    }
    const r = Math.min(4, layout.whiteWidth * 0.2);
    const bh = kh * BLACK_HEIGHT_RATIO;
    this.whiteBase.clear().rect(0, 0, layout.width, kh).fill(hexToNumber(theme.keyBorder));
    for (const k of layout.whites) {
      keyPath(this.whiteBase, k.x + 0.5, 0, k.w - 1, kh - 1, r).fill(IVORY);
      this.whiteBase.rect(k.x + 0.5, kh - 6, k.w - 1, 5).fill({ color: IVORY_SHADE, alpha: 0.35 });
    }
    this.blackBase.clear();
    for (const k of layout.blacks) {
      keyPath(this.blackBase, k.x, 0, k.w, bh, r * 0.6).fill(EBONY);
      this.blackBase.rect(k.x + k.w * 0.18, bh - 8, k.w * 0.64, 5).fill(EBONY_TOP);
    }
    this.builtFor = layout;
    this.layoutDirty = false;
  }

  private applyQuality(key: string, reducedMotion: boolean, smoke: boolean): void {
    const q = QUALITY[key as keyof typeof QUALITY];
    const full = `${key}-${reducedMotion}-${smoke}`;
    if (full === this.qualityKey) return;
    this.qualityKey = full;
    this.quality = q;
    if (q.bloom) {
      this.bloom ??= new AdvancedBloomFilter({ threshold: 0.18, bloomScale: 1.05, brightness: 1 });
      this.bloom.blur = q.bloom.blur;
      this.bloom.quality = q.bloom.quality;
      this.bloom.resolution = q.bloom.resolution;
      this.emissive.filters = [this.bloom];
    } else {
      this.emissive.filters = [];
    }
    this.flow.configure({ enabled: !reducedMotion, fluid: smoke ? q.fluid : false });
    const max = reducedMotion ? 0 : q.maxParticles;
    if (!this.sparks || this.sparks.max !== max) {
      if (this.sparks) {
        this.emissive.removeChild(this.sparks.container);
        this.sparks.container.destroy();
      }
      this.sparks = max > 0 ? new Sparks(max, this.tex.spark) : null;
      if (this.sparks) {
        this.sparks.container.boundsArea = new Rectangle(
          0,
          0,
          this.size.width,
          this.size.fallHeight + this.size.keyboardHeight,
        );
        this.emissive.addChild(this.sparks.container);
      }
    }
  }

  render(f: SceneFrame): void {
    const app = this.app;
    if (!app || this.size.width <= 0) return;
    this.applyQuality(f.quality, f.reducedMotion, f.fx.smoke);
    const q = this.quality!;
    if (this.layoutDirty || this.builtFor !== f.layout) this.buildStatic(f.layout);

    const t = f.nowMs / 1000;
    const motion = !f.reducedMotion;
    this.dyn.clear();
    this.halos.begin();
    this.notes.begin();
    this.notesUp.begin();
    this.glows.begin();
    this.beams.begin();

    if (this.size.fallHeight > 0) {
      if (f.falling.kind === 'song') this.drawFalling(f, q, t, motion);
      else this.drawRising(f, q);
    }
    this.drawKeys(f, t, motion);

    // Effektfarben (Schema) und musikalische Akzente einmal pro Frame
    const palette = paletteFor(f.fx.scheme);
    const events = this.colorizer.events(f.events, palette, t);
    const held = this.colorizer.held(f.held, palette, t);
    const accents = this.accents.detect(events, f.nowMs);
    this.drawEffects(f, q, events, held, accents, motion);
    const ctx: EffectContext = {
      frame: f,
      size: this.size,
      motion,
      quality: q,
      fx: f.fx,
      palette,
      events,
      held,
      accents,
    };
    for (const e of this.effects) e.update(ctx);

    this.halos.end();
    this.notes.end();
    this.notesUp.end();
    this.glows.end();
    this.beams.end();
    this.flow.update({ events, held, dt: f.dt, layout: f.layout, accents, intensity: f.fx.intensity });
    this.sparks?.update(f.dt, this.flow.field, q.flowCoupling);

    app.render();
    this.flow.render();
    this.drawOverlay(f);
  }

  private drawFalling(f: SceneFrame, q: QualityProfile, t: number, motion: boolean): void {
    if (f.falling.kind !== 'song') return;
    const fr = f.falling.frame;
    const { layout } = f;
    const fh = this.size.fallHeight;
    const w = this.size.width;
    const pxPerSec = fh / fr.windowSec;
    const yFor = (sec: number) => fh - (sec - fr.positionSec) * pxPerSec;
    const endVisible = fr.positionSec + fr.windowSec;

    for (const m of fr.measures) {
      if (m.startSec < fr.positionSec - 0.01) continue;
      if (m.startSec > endVisible) break;
      this.dyn.rect(0, Math.round(yFor(m.startSec)), w, 1).fill(MEASURE_LINE);
    }
    if (fr.loop) {
      const yStart = yFor(fr.loop.startSec);
      const yEnd = yFor(fr.loop.endSec);
      if (yEnd > 0) this.dyn.rect(0, 0, w, Math.min(fh, yEnd)).fill({ color: 0x000000, alpha: 0.4 });
      if (yStart < fh)
        this.dyn
          .rect(0, Math.max(0, yStart), w, fh - Math.max(0, yStart))
          .fill({ color: 0x000000, alpha: 0.4 });
      if (yEnd >= 0 && yEnd <= fh) this.dyn.rect(0, Math.round(yEnd) - 1, w, 2).fill(LOOP_LINE);
      if (yStart >= 0 && yStart <= fh) this.dyn.rect(0, Math.round(yStart) - 1, w, 2).fill(LOOP_LINE);
    }

    // Anfängermodus: Führungsstrahl von der kommenden Note zur Taste
    if (fr.beginner) {
      const lead = Math.min(fr.windowSec, 2.5);
      for (let i = firstNoteIndexAtOrAfter(fr.notes, fr.positionSec - 1e-6); i < fr.notes.length; i++) {
        const n = fr.notes[i]!;
        if (n.startSec > fr.positionSec + lead) break;
        const vis = noteVisibility(n, fr);
        if (vis.hidden || vis.accompaniment || vis.alpha < 0.5 || n.startSec < fr.positionSec - 1e-6)
          continue;
        const k = layout.byMidi[n.midi];
        if (!k) continue;
        const prox = 1 - (n.startSec - fr.positionSec) / lead;
        const yBottom = Math.max(0, yFor(n.startSec));
        const inset = k.black ? 1 : Math.max(2, k.w * 0.18);
        const b = this.beams.next();
        b.x = k.x + inset;
        b.y = yBottom;
        b.width = k.w - inset * 2;
        b.height = fh - yBottom;
        b.tint = f.colorOf(n.midi, n.hand);
        b.alpha = 0.15 + 0.4 * prox;
      }
    }

    const pulse = motion ? 0.5 + 0.5 * Math.sin(t * Math.PI * 4) : 1;
    for (
      let i = firstNoteIndexAtOrAfter(fr.notes, fr.positionSec - fr.maxDurationSec);
      i < fr.notes.length;
      i++
    ) {
      const n = fr.notes[i]!;
      if (n.startSec > endVisible) break;
      const end = n.startSec + n.durationSec;
      if (end < fr.positionSec) continue;
      const k = layout.byMidi[n.midi];
      if (!k) continue;
      const vis = noteVisibility(n, fr);
      if (vis.hidden) continue;
      const yBottom = Math.min(fh, yFor(n.startSec));
      const yTop = yFor(end);
      const h = Math.max(6, yBottom - yTop - 1);
      const inset = k.black ? 0.5 : Math.max(1, k.w * 0.08);
      const color = f.colorOf(n.midi, n.hand);
      const current = fr.currentIds?.has(n.id) ?? false;
      // Erwartete Note pulsiert (Kapsel und Schein), klingende Note glüht voll
      const glow = current ? 0.55 + 0.45 * pulse : vis.playing ? 1 : 0.55;

      const cap = this.notes.next();
      cap.x = k.x + inset;
      cap.y = yBottom - h;
      cap.width = k.w - inset * 2;
      cap.height = h;
      cap.tint = current && motion ? mix(color, 0xffffff, 0.35 * pulse) : color;
      cap.alpha = vis.alpha;

      if (q.halo && vis.alpha > 0.25) {
        const hs = this.halos.next();
        hs.x = cap.x - HALO.pad;
        hs.y = cap.y - HALO.pad;
        hs.width = cap.width + HALO.pad * 2;
        hs.height = h + HALO.pad * 2;
        hs.tint = color;
        hs.alpha = 0.35 * glow * vis.alpha;
      }
    }
  }

  private drawRising(f: SceneFrame, q: QualityProfile): void {
    if (f.falling.kind !== 'free') return;
    const fr = f.falling.frame;
    const fh = this.size.fallHeight;
    const pxPerMs = fh / (fr.windowSec * 1000);
    const yFor = (ms: number) => fh - (fr.nowMs - ms) * pxPerMs;
    for (const m of fr.marks) {
      const y = Math.round(yFor(m.timeMs));
      if (y >= 0 && y <= fh) this.dyn.rect(0, y, this.size.width, 1).fill(MEASURE_LINE);
    }
    for (const n of fr.notes) {
      const k = f.layout.byMidi[n.midi];
      if (!k) continue;
      const yTop = yFor(n.startMs);
      const yBottom = n.endMs === null ? fh : yFor(n.endMs);
      if (yTop > fh || yBottom < 0) continue;
      const h = Math.max(6, yBottom - yTop);
      const inset = k.black ? 0.5 : Math.max(1, k.w * 0.08);
      const color = f.colorOf(n.midi, n.midi < fr.splitPoint ? 'left' : 'right');
      const held = n.endMs === null;
      // Anschlagstärke über Leuchtkraft; gehaltene Noten voll
      const alpha = held ? 1 : 0.45 + 0.45 * n.velocity;
      const cap = this.notesUp.next();
      cap.x = k.x + inset;
      cap.y = yTop;
      cap.width = k.w - inset * 2;
      cap.height = h;
      cap.tint = color;
      cap.alpha = alpha;
      if (q.halo) {
        const hs = this.halos.next();
        hs.x = cap.x - HALO.pad;
        hs.y = yTop - HALO.pad;
        hs.width = cap.width + HALO.pad * 2;
        hs.height = h + HALO.pad * 2;
        hs.tint = color;
        hs.alpha = (held ? 0.5 : 0.25) * alpha;
      }
    }
  }

  /** Leuchtende Tasten in Notenfarbe, Lichtschein auf die Nachbartasten, rotes Flackern bei falschen Tasten */
  private drawKeys(f: SceneFrame, t: number, motion: boolean): void {
    const { layout } = f;
    const fh = this.size.fallHeight;
    const kh = this.size.keyboardHeight;
    const r = Math.min(4, layout.whiteWidth * 0.2);
    const bh = kh * BLACK_HEIGHT_RATIO;
    const flicker = motion ? Math.floor(f.nowMs / 45) % 2 === 0 : true;
    const pulse = motion ? 0.5 + 0.5 * Math.sin(t * Math.PI * 4) : 1;
    this.whiteLit.clear();
    this.blackLit.clear();

    for (const l of f.lights) {
      const k = layout.byMidi[l.midi];
      if (!k) continue;
      let amount: number;
      let color = l.color;
      if (l.wrong) {
        color = WRONG;
        amount = flicker ? 0.8 : 0.3;
      } else if (l.expected) {
        amount = (0.18 + 0.3 * pulse) * (l.intensity / 0.45);
      } else {
        amount = 0.45 + 0.4 * l.intensity;
      }
      amount = Math.min(0.92, amount);
      if (k.black) keyPath(this.blackLit, k.x, 0, k.w, bh, r * 0.6).fill(mix(EBONY, color, amount));
      else keyPath(this.whiteLit, k.x + 0.5, 0, k.w - 1, kh - 1, r).fill(mix(IVORY, color, amount));

      // Lichtschein: um die Treffer-Linie, auf die Nachbartasten und ein Stück in den Notenbereich
      const g = this.glows.next();
      g.x = k.x + k.w / 2;
      g.y = fh;
      g.tint = color;
      if (l.wrong) {
        g.width = layout.whiteWidth * 2.2;
        g.height = kh * 0.7;
        g.alpha = flicker ? 0.55 : 0.1;
      } else {
        const strength = l.expected ? 0.2 + 0.3 * pulse : 0.35 + 0.45 * l.intensity;
        g.width = layout.whiteWidth * (3 + 2.5 * l.intensity);
        g.height = kh * 1.3;
        g.alpha = strength;
      }
    }
  }

  /** Funken und Treffer-Blitze (Lichtstreifen, Schockwellen usw. stecken in `effects`) */
  private drawEffects(
    f: SceneFrame,
    q: QualityProfile,
    events: readonly FxEvent[],
    held: readonly HeldNote[],
    accents: readonly Accent[],
    motion: boolean,
  ): void {
    const { layout } = f;
    const fh = this.size.fallHeight;
    const sparks = motion && fh > 0 ? this.sparks : null;
    const gain = f.fx.intensity;

    for (const e of events) {
      const k = layout.byMidi[e.midi];
      if (!k) continue;
      const x = k.x + k.w / 2;
      if (e.kind === 'wrong') {
        this.flashes.push({ midi: e.midi, color: WRONG, t: f.nowMs, wrong: true });
        continue;
      }
      if (e.kind === 'hit') this.flashes.push({ midi: e.midi, color: e.color, t: f.nowMs, wrong: false });
      if (sparks) this.burst(sparks, e, x, fh, k.w, q, gain);
    }
    if (sparks) for (const a of accents) if (a.kind === 'chord') this.chordFan(sparks, f, a, q, gain);

    // Dünner Funkenstrom über gehaltenen Noten
    if (sparks) {
      for (const h of held) {
        const k = layout.byMidi[h.midi];
        if (!k) continue;
        let acc = (this.streamAcc.get(h.midi) ?? Math.random()) + q.streamRate * gain * f.dt;
        while (acc >= 1) {
          acc -= 1;
          sparks.spawn(
            k.x + k.w / 2 + (Math.random() - 0.5) * k.w * 0.5,
            fh - 1,
            (Math.random() - 0.5) * 30,
            -(60 + Math.random() * 120),
            0.3 + Math.random() * 0.45,
            0.18 + Math.random() * 0.14,
            h.color,
          );
        }
        this.streamAcc.set(h.midi, acc);
      }
      if (this.streamAcc.size > 64) this.streamAcc.clear();
    } else if (this.sparks) {
      this.sparks.clear();
    }

    // Treffer: kurzer heller Blitz; falsche Taste: kurzes rotes Flackern (ohne Funken)
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const fl = this.flashes[i]!;
      const age = (f.nowMs - fl.t) / (fl.wrong ? 260 : 320);
      const k = layout.byMidi[fl.midi];
      if (age >= 1 || !k) {
        this.flashes.splice(i, 1);
        continue;
      }
      const g = this.glows.next();
      g.x = k.x + k.w / 2;
      g.y = fh;
      g.tint = fl.wrong ? WRONG : mix(fl.color, 0xffffff, 0.5);
      if (fl.wrong) {
        const on = motion ? Math.floor((f.nowMs - fl.t) / 45) % 2 === 0 : true;
        g.width = layout.whiteWidth * 2.4;
        g.height = this.size.keyboardHeight * 0.8;
        g.alpha = on ? 0.7 * (1 - age) : 0.08;
      } else {
        g.width = layout.whiteWidth * (5 + 4 * age);
        g.height = this.size.keyboardHeight * (1.2 + age);
        g.alpha = 0.9 * (1 - age) ** 2;
      }
    }
  }

  private burst(
    sparks: Sparks,
    e: FxEvent,
    x: number,
    y: number,
    keyW: number,
    q: QualityProfile,
    gain: number,
  ): void {
    const kind = e.kind === 'wrong' ? 'press' : e.kind;
    const n = Math.round(burstCount(kind, e.velocity, e.strength, q) * gain);
    const life = burstLife(e.velocity);
    const power = 0.6 + 0.7 * e.velocity;
    const spread = kind === 'hit' ? 1.05 : 0.7;
    for (let i = 0; i < n; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * spread;
      const speed = (140 + Math.random() * 360) * power * (kind === 'hit' ? 1.15 : 1);
      // Mischung aus Notenfarbe und weißglühenden Funken
      const color = Math.random() < 0.25 ? mix(e.color, 0xffffff, 0.7) : e.color;
      sparks.spawn(
        x + (Math.random() - 0.5) * keyW * 0.8,
        y - 1,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        life * (0.5 + Math.random() * 0.5),
        0.18 + Math.random() * 0.32,
        color,
      );
    }
  }

  /** Akkord: breiter Funkenfächer über die ganze Tastengruppe */
  private chordFan(sparks: Sparks, f: SceneFrame, a: Accent, q: QualityProfile, gain: number): void {
    const span = spanOf(f, a.midis);
    if (!span) return;
    const fh = this.size.fallHeight;
    const n = Math.round((40 + 50 * a.velocity) * q.particleScale * gain);
    const half = span.half + f.layout.whiteWidth;
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1;
      // Fächer: außen schräg nach außen, in der Mitte steil nach oben
      const angle = -Math.PI / 2 + u * 0.9 + (Math.random() - 0.5) * 0.3;
      const speed = (260 + Math.random() * 520) * (0.7 + 0.6 * a.velocity);
      sparks.spawn(
        span.x + u * half,
        fh - 1,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        0.6 + Math.random() * 0.7,
        0.22 + Math.random() * 0.34,
        Math.random() < 0.35 ? mix(a.color, 0xffffff, 0.7) : a.color,
      );
    }
  }

  /** Text und Zeichen scharf über dem WebGL-Bild */
  private drawOverlay(f: SceneFrame): void {
    const ctx = this.octx;
    if (!ctx) return;
    const { width, fallHeight: fh, keyboardHeight: kh, dpr } = this.size;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, fh + kh);
    if (fh > 0) {
      if (f.falling.kind === 'song') drawFallingLabels(ctx, f.layout, fh, f.falling.frame);
      else drawRisingLabels(ctx, f.layout, fh, f.falling.frame);
    }
    ctx.translate(0, fh);
    drawKeyboardAnnotations(ctx, f.layout, kh, f.keyboard);
  }

  destroy(): void {
    for (const e of this.effects) e.destroy();
    this.effects = [];
    this.host = null;
    this.flow.destroy();
    this.overlay?.remove();
    this.overlay = null;
    this.octx = null;
    const app = this.app;
    this.app = null;
    if (app) {
      app.canvas.remove();
      app.destroy(true, { children: true, texture: true });
    }
  }
}
