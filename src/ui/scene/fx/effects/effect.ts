/**
 * Gemeinsame Schnittstelle der Bühnen-Effekte. Der Renderer hält eine Liste davon und ruft sie pro
 * Frame auf; ein neuer Effekt ist eine neue Klasse, der Renderer bleibt unverändert (Open/Closed).
 * Jeder Effekt legt seine Pixi-Objekte selbst an und räumt sie in `destroy` wieder ab.
 */
import type { QualityProfile } from '../../quality';
import type { FxEvent, FxOptions, HeldNote, SceneFrame, SceneSize } from '../../types';
import type { Accent } from '../accents';
import type { EffectPalette } from '../palette';

export interface EffectContext {
  frame: SceneFrame;
  size: SceneSize;
  /** Animationen erlaubt (nicht bei reduzierter Bewegung) */
  motion: boolean;
  quality: QualityProfile;
  fx: FxOptions;
  palette: EffectPalette;
  /** Anschläge mit Effektfarben (Farbschema schon angewandt) */
  events: readonly FxEvent[];
  held: readonly HeldNote[];
  accents: readonly Accent[];
}

export interface SceneEffect {
  update(ctx: EffectContext): void;
  resize(size: SceneSize): void;
  destroy(): void;
}

/** Mitte einer Taste in px, oder undefined außerhalb der Klaviatur */
export function keyCenter(frame: SceneFrame, midi: number): number | undefined {
  const k = frame.layout.byMidi[midi];
  return k ? k.x + k.w / 2 : undefined;
}

/** Mitte und halbe Breite einer Tastengruppe (Akkord) */
export function spanOf(frame: SceneFrame, midis: readonly number[]): { x: number; half: number } | null {
  let lo = Infinity;
  let hi = -Infinity;
  for (const m of midis) {
    const k = frame.layout.byMidi[m];
    if (!k) continue;
    lo = Math.min(lo, k.x);
    hi = Math.max(hi, k.x + k.w);
  }
  return lo <= hi ? { x: (lo + hi) / 2, half: (hi - lo) / 2 } : null;
}
