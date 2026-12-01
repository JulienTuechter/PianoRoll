import { create } from 'zustand';
import type { MusicalKey } from '../../core/key-detection/key';
import type { TheoryProgress } from '../../core/theory/progress';

interface TheoryState {
  lessonId: string | null;
  /** Im Quintenzirkel gewählte Tonart (bleibt beim Lektionswechsel erhalten) */
  key: MusicalKey;
  /** Aus dem freien Spiel gefragt: „Was bedeutet V7?“ */
  asked: { numeral: string; key: MusicalKey } | null;
  progress: TheoryProgress;
  set(partial: Partial<Omit<TheoryState, 'set'>>): void;
}

export const useTheory = create<TheoryState>()((set) => ({
  lessonId: null,
  key: { tonicPc: 0, mode: 'major' },
  asked: null,
  progress: {},
  set: (partial) => set(partial),
}));
