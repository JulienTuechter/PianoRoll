/**
 * Lektionen als Daten: Modul → Lektion → Erklärtext, interaktiver Teil und Aufgaben.
 * Ein neues Modul ist eine Datei in modules/ und ein Eintrag in MODULES.
 */
import { chordsModule } from './modules/chords';
import { circleModule } from './modules/circle';
import { functionsModule } from './modules/functions';
import { intervalsModule } from './modules/intervals';
import { scalesModule } from './modules/scales';
import type { ChordType, LocalText, ScaleType } from './music';
import type { Task } from './task';

/** Interaktiver Teil einer Lektion (die UI kennt zu jeder Art eine Komponente) */
export type Explore =
  | { kind: 'circle' }
  | { kind: 'intervals' }
  | { kind: 'scales'; types: readonly ScaleType[] }
  | { kind: 'chords'; types: readonly ChordType[]; inversions?: boolean }
  | {
      kind: 'progressions';
      items: readonly { label: LocalText; major?: readonly string[]; minor?: readonly string[] }[];
    };

export interface Lesson {
  id: string;
  title: LocalText;
  /** Absätze */
  text: readonly LocalText[];
  explore: Explore;
  tasks: readonly Task[];
}

export interface Module {
  id: string;
  title: LocalText;
  lessons: readonly Lesson[];
}

export const MODULES: readonly Module[] = [
  circleModule,
  intervalsModule,
  scalesModule,
  chordsModule,
  functionsModule,
];

export const LESSONS: readonly Lesson[] = MODULES.flatMap((m) => m.lessons);

export function lessonById(id: string): Lesson | undefined {
  return LESSONS.find((l) => l.id === id);
}

export function nextLesson(id: string): Lesson | undefined {
  const i = LESSONS.findIndex((l) => l.id === id);
  return i < 0 ? undefined : LESSONS[i + 1];
}

/** Passende Lektion zu einer Stufe („Was bedeutet V7?“) */
export function lessonForNumeral(numeral: string): string {
  if (/sus|5$/.test(numeral)) return 'chords-sus-power';
  // Zwischendominanten und Tritonus-Vertreter
  if (numeral.includes('/') || numeral === '♭II7') return 'functions-251';
  if (/7|9|13|ø/.test(numeral)) return 'chords-sevenths';
  return 'functions-tsd';
}
