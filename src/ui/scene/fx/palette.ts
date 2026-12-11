/**
 * Farbschemata der Effekte (Rauch, Funken, Schockwellen, Lichtstreifen).
 * Die Notenkapseln und Tasten behalten ihre Farben (Hand bzw. Tonhöhe), denn die tragen beim Üben
 * Information; das Schema färbt nur das, was drumherum leuchtet.
 *
 * Jedes Schema ist eine Strategie (EffectPalette); `paletteFor` ist die Fabrik dazu.
 */
import type { FxScheme } from '../../store/settings';
import { mix, oklchToNumber } from '../colors';
import type { FxEvent, HeldNote } from '../types';

export interface EffectPalette {
  readonly id: FxScheme;
  /**
   * Effektfarbe für eine Note.
   * @param base Notenfarbe (Hand oder Tonhöhe)
   * @param velocity 0..1
   * @param timeSec laufende Zeit (für Schemata, die langsam wandern)
   */
  color(base: number, midi: number, velocity: number, timeSec: number): number;
  /** Grundfarbe des Lichtstreifens über den Tasten */
  readonly saber: number;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
/** Lage auf der Klaviatur, 0 = A0 … 1 = C8 */
const pitchT = (midi: number) => clamp01((midi - 21) / 87);

/** Tabelle je Tonhöhe, damit pro Frame nicht umgerechnet wird */
function byPitch(f: (t: number) => number): (midi: number) => number {
  const table: number[] = [];
  for (let m = 0; m < 128; m++) table[m] = f(pitchT(m));
  return (midi) => table[Math.max(0, Math.min(127, Math.round(midi)))]!;
}

const notes: EffectPalette = {
  id: 'notes',
  color: (base) => base,
  saber: 0xff9a4a,
};

const neonTable = byPitch((t) => oklchToNumber(0.74, 0.2, 200 + 130 * t));
const neon: EffectPalette = {
  id: 'neon',
  // Cyan (tief) → Violett → Magenta (hoch), dazu ein leichtes Wandern im Takt der Zeit
  color: (_b, midi, _v, t) => mix(neonTable(midi), 0xff2bd6, 0.25 + 0.25 * Math.sin(t * 0.8 + midi * 0.3)),
  saber: 0xd04bff,
};

const EMBER = 0xc8200e;
const FLAME = 0xff7a18;
const WHITE_HOT = 0xffe7a3;
const fire: EffectPalette = {
  id: 'fire',
  // Anschlagstärke = Temperatur: leise glimmt rot, laut glüht gelb-weiß
  color: (_b, _m, v) => (v < 0.5 ? mix(EMBER, FLAME, v * 2) : mix(FLAME, WHITE_HOT, (v - 0.5) * 2)),
  saber: 0xff6a1a,
};

const oceanTable = byPitch((t) => oklchToNumber(0.72, 0.13, 250 - 70 * t));
const ocean: EffectPalette = {
  id: 'ocean',
  color: (_b, midi) => oceanTable(midi),
  saber: 0x3ad0ff,
};

const aurora: EffectPalette = {
  id: 'aurora',
  // Grün → Türkis → Violett, wandert langsam über die Klaviatur
  color: (_b, midi, _v, t) => {
    const phase = (pitchT(midi) + t * 0.05) % 1;
    const hue = 150 + 160 * (0.5 - 0.5 * Math.cos(phase * Math.PI * 2));
    return oklchToNumber(0.8, 0.16, hue);
  },
  saber: 0x5cffc1,
};

const pastelTable = byPitch((t) => oklchToNumber(0.88, 0.08, 360 * t));
const pastel: EffectPalette = {
  id: 'pastel',
  color: (_b, midi) => pastelTable(midi),
  saber: 0xffc6e5,
};

const PALETTES: Record<FxScheme, EffectPalette> = { notes, neon, fire, ocean, aurora, pastel };

export function paletteFor(scheme: FxScheme): EffectPalette {
  return PALETTES[scheme] ?? notes;
}

/**
 * Wendet ein Schema auf die Anschläge und gehaltenen Noten eines Frames an.
 * Verwendet seine Objekte wieder (keine neuen pro Frame); falsche Tasten bleiben rot.
 */
export class EffectColorizer {
  private readonly ev: FxEvent[] = [];
  private readonly hd: HeldNote[] = [];

  events(src: readonly FxEvent[], palette: EffectPalette, timeSec: number): readonly FxEvent[] {
    if (palette.id === 'notes') return src;
    const out = this.ev;
    out.length = src.length;
    for (let i = 0; i < src.length; i++) {
      const e = src[i]!;
      const o = (out[i] ??= { ...e });
      Object.assign(o, e);
      if (e.kind !== 'wrong') o.color = palette.color(e.color, e.midi, e.velocity, timeSec);
    }
    return out;
  }

  held(src: readonly HeldNote[], palette: EffectPalette, timeSec: number): readonly HeldNote[] {
    if (palette.id === 'notes') return src;
    const out = this.hd;
    out.length = src.length;
    for (let i = 0; i < src.length; i++) {
      const h = src[i]!;
      const o = (out[i] ??= { midi: 0, color: 0 });
      o.midi = h.midi;
      // gehaltene Noten: mittlere Stärke (Feuer glüht orange)
      o.color = palette.color(h.color, h.midi, 0.6, timeSec);
    }
    return out;
  }
}
