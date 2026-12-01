import { describe, expect, it } from 'vitest';
import { key } from './music';
import { completeLesson, mergeProgress, parseProgress, recordAnswer, successRate } from './progress';
import { answerTask, freshTask, retryTask, type Task, type TaskInput, type TaskState } from './task';

const base = { id: 't', prompt: { de: '', en: '' }, explain: { de: '', en: '' } };
const note = (midi: number, sounding: number[] = [midi], click = false): TaskInput => ({
  type: 'note',
  midi,
  sounding,
  click,
});
const run = (task: Task, ...inputs: TaskInput[]): TaskState =>
  inputs.reduce((s, i) => answerTask(task, s, i), freshTask);

describe('play-notes', () => {
  const task: Task = { ...base, type: 'play-notes', notes: [2, 4, 6] };
  it('verlangt die Reihenfolge, nicht die Oktave', () => {
    expect(run(task, note(62), note(64)).step).toBe(2);
    expect(run(task, note(62), note(76), note(42)).status).toBe('correct');
    expect(run(task, note(62), note(66)).status).toBe('wrong');
  });
});

describe('play-chord', () => {
  const task: Task = { ...base, type: 'play-chord', pcs: [0, 4, 7] };
  it('wartet auf alle Töne, Verdopplungen sind erlaubt', () => {
    expect(run(task, note(60), note(64, [60, 64])).status).toBe('open');
    expect(run(task, note(67, [48, 60, 64, 67])).status).toBe('correct');
  });
  it('nacheinander losgelassene Töne zählen nicht als Akkord, geklickte schon', () => {
    expect(run(task, note(60), note(64), note(67)).status).toBe('open');
    expect(run(task, note(60, [60], true), note(64, [64], true), note(67, [67], true)).status).toBe(
      'correct',
    );
  });
  it('fremde Töne sind falsch', () => {
    expect(run(task, note(61, [60, 61])).status).toBe('wrong');
  });
  it('Umkehrung: der Basston entscheidet', () => {
    const inv: Task = { ...task, bassPc: 4 };
    expect(run(inv, note(72, [64, 67, 72])).status).toBe('correct');
    expect(run(inv, note(67, [60, 64, 67])).status).toBe('wrong');
  });
});

describe('Auswahl und Kreis', () => {
  it('vergleicht die Antwort', () => {
    const c: Task = { ...base, type: 'choose-answer', options: [base.prompt, base.prompt], correct: 1 };
    expect(run(c, { type: 'choice', index: 1 }).status).toBe('correct');
    expect(run(c, { type: 'choice', index: 0 }).status).toBe('wrong');
    const p: Task = { ...base, type: 'pick-on-circle', target: key('G') };
    expect(run(p, { type: 'pick', key: key('G') }).status).toBe('correct');
    expect(run(p, { type: 'pick', key: key('Gm') }).status).toBe('wrong');
  });
  it('ignoriert unpassende Eingaben', () => {
    const c: Task = { ...base, type: 'choose-answer', options: [base.prompt], correct: 0 };
    expect(answerTask(c, freshTask, note(60))).toBe(freshTask);
  });
});

describe('Versuche', () => {
  it('nur der erste zählt; nach der Auswertung ändert sich nichts mehr', () => {
    const c: Task = { ...base, type: 'choose-answer', options: [base.prompt, base.prompt], correct: 1 };
    const wrong = run(c, { type: 'choice', index: 0 });
    expect(answerTask(c, wrong, { type: 'choice', index: 1 })).toBe(wrong);
    const again = answerTask(c, retryTask(wrong), { type: 'choice', index: 1 });
    expect(again).toMatchObject({ status: 'correct', first: false });
  });
});

describe('Fortschritt', () => {
  it('zählt Antworten und merkt sich den Abschluss', () => {
    let p = recordAnswer({}, 'a', true, 1);
    p = recordAnswer(p, 'a', false, 2);
    expect(successRate(p.a)).toBe(0.5);
    expect(successRate(p.b)).toBeNull();
    expect(p.a!.completed).toBe(false);
    expect(completeLesson(p, 'a', 3).a).toEqual({ completed: true, correct: 1, answered: 2, lastAt: 3 });
  });
  it('verwirft unbrauchbare Daten', () => {
    expect(parseProgress(null)).toEqual({});
    expect(parseProgress({ a: 1, b: { answered: 2, correct: 9, completed: 'x' } })).toEqual({
      b: { completed: false, correct: 2, answered: 2, lastAt: 0 },
    });
  });
  it('führt zwei Stände zusammen, ohne doppelt zu zählen', () => {
    const a = { x: { completed: true, correct: 1, answered: 2, lastAt: 5 } };
    const b = {
      x: { completed: false, correct: 4, answered: 4, lastAt: 3 },
      y: { completed: false, correct: 0, answered: 1, lastAt: 1 },
    };
    expect(mergeProgress(a, b)).toEqual({
      x: { completed: true, correct: 4, answered: 4, lastAt: 5 },
      y: b.y,
    });
    expect(mergeProgress(a, a)).toEqual(a);
  });
});
