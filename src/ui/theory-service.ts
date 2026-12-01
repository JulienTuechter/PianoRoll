/** Lernmodus „Musiktheorie“: Öffnen/Schließen, Fortschritt, Vorspielen und Markierungen auf der Klaviatur. */
import type { MusicalKey } from '../core/key-detection/key';
import {
  completeLesson,
  parseProgress,
  recordAnswer,
  THEORY_PROGRESS_KEY,
  type TheoryProgress,
} from '../core/theory/progress';
import { harmonyLive, type TheoryMarks } from './harmony-service';
import { libraryRepo } from './library-repo';
import { audio, closeSong, transport } from './runtime';
import { useApp } from './store/app-store';
import { useSettings } from './store/settings';
import { useTheory } from './store/theory-store';

export function openTheory(): void {
  if (useApp.getState().recording) return;
  if (transport.state === 'playing') transport.pause();
  useApp.getState().set({ theoryOpen: true });
}

/** „Was bedeutet V7?“: öffnet die passende Lektion zur gezeigten Stufe. */
export function askNumeral(numeral: string, key: MusicalKey): void {
  useTheory.getState().set({ asked: { numeral, key }, key, lessonId: null });
  openTheory();
}

export function closeTheory(): void {
  useApp.getState().set({ theoryOpen: false });
}

/** „Hier üben“: Tonart fest einstellen und ins freie Spiel wechseln. */
export function practiceInKey(key: MusicalKey): void {
  useSettings.getState().update({ harmonyKey: key, harmonyFree: true });
  closeTheory();
  closeSong();
}

// ── Fortschritt ───────────────────────────────────────────────────────

let loading: Promise<void> | null = null;

/** Lädt den Fortschritt (einmal, bzw. mit `force` nach dem Einspielen einer Sicherung). */
export function loadTheoryProgress(force = false): Promise<void> {
  if (force) loading = null;
  loading ??= (async () => {
    try {
      useTheory
        .getState()
        .set({ progress: parseProgress(await libraryRepo.getSetting(THEORY_PROGRESS_KEY)) });
    } catch (err) {
      console.warn('Theorie-Fortschritt konnte nicht gelesen werden', err);
    }
  })();
  return loading;
}

async function saveProgress(change: (p: TheoryProgress) => TheoryProgress): Promise<void> {
  // Erst laden, damit eine schnelle Antwort keinen gespeicherten Stand überschreibt
  await loadTheoryProgress();
  const progress = change(useTheory.getState().progress);
  useTheory.getState().set({ progress });
  try {
    await libraryRepo.setSetting(THEORY_PROGRESS_KEY, progress);
  } catch (err) {
    console.warn('Theorie-Fortschritt konnte nicht gespeichert werden', err);
  }
}

export function saveAnswer(lessonId: string, ok: boolean): void {
  void saveProgress((p) => recordAnswer(p, lessonId, ok, Date.now()));
}

export function saveCompleted(lessonId: string): void {
  void saveProgress((p) => completeLesson(p, lessonId, Date.now()));
}

// ── Vorspielen ────────────────────────────────────────────────────────

let timers: ReturnType<typeof setTimeout>[] = [];

export function stopPlaying(): void {
  timers.forEach(clearTimeout);
  timers = [];
  audio.allNotesOff('app');
}

/** Töne bzw. Akkorde nacheinander vorspielen und auf der Klaviatur zeigen; danach gilt wieder `marks`. */
export function playSequence(
  steps: readonly (readonly number[])[],
  stepMs: number,
  marks: TheoryMarks,
): void {
  stopPlaying();
  steps.forEach((midis, i) => {
    timers.push(
      setTimeout(() => {
        for (const m of midis) audio.playNote('app', m, 0.6, 0, (stepMs / 1000) * 0.95);
        setMarks({ ...marks, ghost: midis });
      }, i * stepMs),
    );
  });
  timers.push(setTimeout(() => setMarks(marks), steps.length * stepMs));
}

/** Markierungen der Lektion auf der Klaviatur (ersetzen Vorschläge und Skalentöne des freien Spiels) */
export function setMarks(marks: TheoryMarks): void {
  harmonyLive.theory = marks;
}
