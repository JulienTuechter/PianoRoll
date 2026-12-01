/** Lernfortschritt der Theorie-Lektionen: wird als ein Wert in der lokalen Datenbank abgelegt. */

export interface LessonProgress {
  completed: boolean;
  /** Richtige Antworten im ersten Versuch */
  correct: number;
  answered: number;
  lastAt: number;
}

export type TheoryProgress = Record<string, LessonProgress>;

/** Schlüssel im Einstellungsspeicher (IndexedDB „kv“) */
export const THEORY_PROGRESS_KEY = 'theoryProgress';

const empty: LessonProgress = { completed: false, correct: 0, answered: 0, lastAt: 0 };

export function recordAnswer(p: TheoryProgress, lesson: string, ok: boolean, now: number): TheoryProgress {
  const l = p[lesson] ?? empty;
  return {
    ...p,
    [lesson]: { ...l, correct: l.correct + (ok ? 1 : 0), answered: l.answered + 1, lastAt: now },
  };
}

export function completeLesson(p: TheoryProgress, lesson: string, now: number): TheoryProgress {
  return { ...p, [lesson]: { ...(p[lesson] ?? empty), completed: true, lastAt: now } };
}

/** Quote richtiger Antworten 0..1, null ohne Antworten */
export function successRate(l: LessonProgress | undefined): number | null {
  return l && l.answered > 0 ? l.correct / l.answered : null;
}

const count = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;

/** Gespeicherte Daten prüfen; Unbrauchbares wird übersprungen. */
export function parseProgress(raw: unknown): TheoryProgress {
  const out: TheoryProgress = {};
  if (typeof raw !== 'object' || raw === null) return out;
  for (const [id, v] of Object.entries(raw)) {
    if (typeof v !== 'object' || v === null) continue;
    const l = v as Record<string, unknown>;
    const answered = count(l.answered);
    out[id] = {
      completed: l.completed === true,
      correct: Math.min(answered, count(l.correct)),
      answered,
      lastAt: count(l.lastAt),
    };
  }
  return out;
}

/** Zwei Stände zusammenführen (Datensicherung): abgeschlossen bleibt abgeschlossen, der längere Verlauf gewinnt. */
export function mergeProgress(a: TheoryProgress, b: TheoryProgress): TheoryProgress {
  const out: TheoryProgress = { ...a };
  for (const [id, y] of Object.entries(b)) {
    const x = out[id];
    if (!x) {
      out[id] = y;
      continue;
    }
    const longer = y.answered > x.answered ? y : x;
    out[id] = { ...longer, completed: x.completed || y.completed, lastAt: Math.max(x.lastAt, y.lastAt) };
  }
  return out;
}
