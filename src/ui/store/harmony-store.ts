import { create } from 'zustand';
import type { ChordSegment } from '../../core/chord-detection/song-chords';
import type { DetectedChord } from '../../core/chord-detection/chord';
import type { ChordSuggestion } from '../../core/harmony-suggestions/harmony';
import type { LightShape } from '../../core/harmony-suggestions/styles';
import type { SurpriseReason } from '../../core/harmony-suggestions/surprise';
import type { MusicalKey } from '../../core/key-detection/key';

export type KeySource = 'manual' | 'auto' | 'song' | 'none';

export interface SuggestionChip extends ChordSuggestion {
  bass: number;
  upper: number[];
  /** Reduziertes Voicing: welche zwei Töne gemeint sind */
  light?: LightShape | null;
  /** Nur bei „Überrasche mich“: warum dieser leiterfremde Akkord passt */
  reason?: SurpriseReason;
}

interface HarmonyState {
  /** Freispiel: zuletzt erkannter Akkord und ob er gerade noch klingt */
  chord: DetectedChord | null;
  chordSounding: boolean;
  /** Es klingen genau zwei Töne, die sich nicht eindeutig deuten lassen */
  dyadAmbiguous: boolean;
  /** Römische Stufe des Akkords in der Tonart */
  chordNumeral: string | null;
  key: MusicalKey | null;
  keySource: KeySource;
  keyConfidence: number;
  suggestions: SuggestionChip[];
  /** Stil Blues mit Führung: erwarteter Takt (0..11) */
  bluesBar: number;
  /** Stück */
  songKey: MusicalKey | null;
  segments: ChordSegment[];
  /** Angepinnter Vorschlag (Ghost-Notes bleiben sichtbar) */
  pinned: string | null;
  set(partial: Partial<Omit<HarmonyState, 'set'>>): void;
}

export const useHarmony = create<HarmonyState>()((set) => ({
  chord: null,
  chordSounding: false,
  dyadAmbiguous: false,
  chordNumeral: null,
  key: null,
  keySource: 'none',
  keyConfidence: 0,
  suggestions: [],
  bluesBar: 0,
  songKey: null,
  segments: [],
  pinned: null,
  set: (partial) => set(partial),
}));
