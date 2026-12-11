/**
 * Texturen der WebGL-Bühne, einmal auf einem Canvas gezeichnet. Alle weiß, damit `tint` die Farbe setzt.
 */
import { Texture } from 'pixi.js';

/** Abmessungen der Kapsel-Textur (Nine-Slice: Ecken bleiben rund, die Mitte wird gestreckt) */
export const CAP = { w: 24, h: 48, r: 7, border: 8, borderV: 9 };
export const HALO = { w: 72, h: 104, pad: 22, border: 30, borderV: 34 };

export function canvasOf(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/** Kapsel: weißer Umriss + innerer Verlauf (am Kopf hell). Weiß, damit `tint` die Notenfarbe setzt. */
export function capsuleTexture(headAtBottom: boolean): Texture {
  const [c, ctx] = canvasOf(CAP.w, CAP.h);
  const g = ctx.createLinearGradient(0, 0, 0, CAP.h);
  const tail = 'rgba(255,255,255,0.16)';
  const head = 'rgba(255,255,255,0.78)';
  g.addColorStop(0, headAtBottom ? tail : head);
  g.addColorStop(1, headAtBottom ? head : tail);
  ctx.beginPath();
  ctx.roundRect(1, 1, CAP.w - 2, CAP.h - 2, CAP.r);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(255,255,255,1)';
  ctx.stroke();
  return Texture.from(c);
}

/** Weicher Lichtschein um eine Kapsel */
export function haloTexture(): Texture {
  const [c, ctx] = canvasOf(HALO.w, HALO.h);
  ctx.shadowColor = 'rgba(255,255,255,1)';
  ctx.shadowBlur = 16;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.roundRect(HALO.pad, HALO.pad, HALO.w - HALO.pad * 2, HALO.h - HALO.pad * 2, CAP.r);
  ctx.fill();
  return Texture.from(c);
}

/** Runder Lichtfleck (Tastenlicht, Funken) */
export function radialTexture(size: number, core = 0): Texture {
  const [c, ctx] = canvasOf(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  if (core > 0) g.addColorStop(core, 'rgba(255,255,255,0.7)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return Texture.from(c);
}

/** Vertikaler Verlauf: transparent oben → voll unten (Führungsstrahl) bzw. symmetrisch (Lichtband) */
export function rampTexture(symmetric: boolean): Texture {
  const [c, ctx] = canvasOf(4, 64);
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  if (symmetric) g.addColorStop(0.5, 'rgba(255,255,255,1)');
  g.addColorStop(1, symmetric ? 'rgba(255,255,255,0)' : 'rgba(255,255,255,1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 64);
  return Texture.from(c);
}

/** Halber Ring (Kuppel) mit weichem Rand: Mittelpunkt unten in der Mitte, Ring bei 85 % des Radius */
export function domeTexture(size: number): Texture {
  const h = size / 2;
  const [c, ctx] = canvasOf(size, h);
  const g = ctx.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.7, 'rgba(255,255,255,0)');
  g.addColorStop(0.83, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.86, 'rgba(255,255,255,1)');
  g.addColorStop(0.9, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, h);
  return Texture.from(c);
}

/** Vertikaler Verlauf: oben voll → unten transparent (Licht in der Taste) */
export function rampDownTexture(): Texture {
  const [c, ctx] = canvasOf(4, 64);
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 64);
  return Texture.from(c);
}
