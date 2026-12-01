/** Aufgaben und ihre Auswertung: reine Funktionen, ohne UI und ohne Eingabegeräte. */
import { pc, sameKey, type MusicalKey } from '../key-detection/key';
import type { LocalText } from './music';

interface TaskBase {
  id: string;
  prompt: LocalText;
  /** Begründung, erscheint nach jeder Antwort */
  explain: LocalText;
}

/** Töne nacheinander, Oktavlage beliebig */
export interface PlayNotesTask extends TaskBase {
  type: 'play-notes';
  notes: readonly number[];
}

/** Töne gleichzeitig (per Maus auch nacheinander), Oktavlage und Verdopplungen beliebig */
export interface PlayChordTask extends TaskBase {
  type: 'play-chord';
  pcs: readonly number[];
  /** Verlangter tiefster Ton (Umkehrungen) */
  bassPc?: number;
}

export interface ChooseTask extends TaskBase {
  type: 'choose-answer';
  options: readonly LocalText[];
  correct: number;
}

export interface PickOnCircleTask extends TaskBase {
  type: 'pick-on-circle';
  target: MusicalKey;
}

export type Task = PlayNotesTask | PlayChordTask | ChooseTask | PickOnCircleTask;

export type TaskInput =
  /** `sounding`: alle gerade klingenden Tasten; `click`: Maus/Touch kann keine Akkorde greifen, Töne werden gesammelt */
  | { type: 'note'; midi: number; sounding: readonly number[]; click: boolean }
  | { type: 'choice'; index: number }
  | { type: 'pick'; key: MusicalKey };

export interface TaskState {
  status: 'open' | 'correct' | 'wrong';
  /** play-notes: wie viele Töne schon stimmen */
  step: number;
  /** play-chord: per Klick gesammelte Tasten */
  collected: readonly number[];
  /** Ergebnis der ersten Antwort (zählt für die Quote); null = noch keine */
  first: boolean | null;
}

export const freshTask: TaskState = { status: 'open', step: 0, collected: [], first: null };

/** Neuer Versuch derselben Aufgabe; die erste Antwort bleibt gewertet. */
export function retryTask(s: TaskState): TaskState {
  return { ...freshTask, first: s.first };
}

function settle(s: TaskState, ok: boolean): TaskState {
  return { ...s, status: ok ? 'correct' : 'wrong', first: s.first ?? ok };
}

/** Verarbeitet eine Eingabe. Unpassende Eingabearten und Eingaben nach der Auswertung ändern nichts. */
export function answerTask(task: Task, s: TaskState, input: TaskInput): TaskState {
  if (s.status !== 'open') return s;
  switch (task.type) {
    case 'choose-answer':
      return input.type === 'choice' ? settle(s, input.index === task.correct) : s;
    case 'pick-on-circle':
      return input.type === 'pick' ? settle(s, sameKey(input.key, task.target)) : s;
    case 'play-notes': {
      if (input.type !== 'note') return s;
      if (pc(input.midi) !== pc(task.notes[s.step] ?? -1)) return settle(s, false);
      const step = s.step + 1;
      return step >= task.notes.length ? settle({ ...s, step }, true) : { ...s, step };
    }
    case 'play-chord': {
      if (input.type !== 'note') return s;
      const collected = input.click ? [...s.collected, input.midi] : s.collected;
      const midis = [...new Set([...collected, ...input.sounding, input.midi])];
      const want = new Set(task.pcs.map(pc));
      const got = new Set(midis.map(pc));
      const next = { ...s, collected };
      if ([...got].some((p) => !want.has(p))) return settle(next, false);
      if (got.size < want.size) return next;
      return settle(next, task.bassPc === undefined || pc(Math.min(...midis)) === pc(task.bassPc));
    }
  }
}
