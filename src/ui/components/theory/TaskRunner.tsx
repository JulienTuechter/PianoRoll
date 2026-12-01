import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { nextLesson, type Lesson } from '../../../core/theory/lessons';
import { answerTask, freshTask, retryTask, type TaskInput, type TaskState } from '../../../core/theory/task';
import { useT } from '../../i18n';
import { hub } from '../../runtime';
import { useTheory } from '../../store/theory-store';
import { saveAnswer, saveCompleted, setMarks, stopPlaying } from '../../theory-service';
import { Circle } from './Circle';
import { useText } from './useText';

/** Aufgaben einer Lektion der Reihe nach, mit Rückmeldung. Die erste Antwort zählt für die Quote. */
export function TaskRunner({ lesson }: { lesson: Lesson }) {
  const t = useT();
  const text = useText();
  const [index, setIndex] = useState(0);
  const [state, setState] = useState<TaskState>(freshTask);
  const [correct, setCorrect] = useState(0);
  const task = lesson.tasks[index];

  // Nichts auf der Klaviatur darf die Lösung verraten
  useEffect(() => {
    stopPlaying();
    setMarks({});
  }, []);

  const input = useCallback(
    (i: TaskInput) => {
      if (!task) return;
      const next = answerTask(task, state, i);
      if (next === state) return;
      setState(next);
      if (state.first === null && next.first !== null) {
        if (next.first) setCorrect((c) => c + 1);
        saveAnswer(lesson.id, next.first);
      }
    },
    [task, state, lesson.id],
  );

  // Eingabe-Pipeline (MIDI, Computertastatur, Klick); der Handler liest immer den neuesten Stand
  const latest = useRef(input);
  useLayoutEffect(() => {
    latest.current = input;
  });
  useEffect(
    () =>
      hub.subscribe((e) => {
        if (e.type !== 'noteon') return;
        const sounding = [...hub.pressed.keys(), ...hub.sustained];
        latest.current({ type: 'note', midi: e.midi, sounding, click: e.source === 'pointer' });
      }),
    [],
  );

  const goTo = (i: number) => {
    setIndex(i);
    setState(freshTask);
  };

  if (!task) {
    const next = nextLesson(lesson.id);
    return (
      <div className="task">
        <p role="status" className="task-done">
          {t.theory.finished(correct, lesson.tasks.length)}
        </p>
        <div className="task-actions">
          {next && (
            <button
              className="btn primary"
              onClick={() => useTheory.getState().set({ lessonId: next.id, asked: null })}
            >
              {t.theory.nextLesson(text(next.title))}
            </button>
          )}
          <button
            className="btn"
            onClick={() => {
              setCorrect(0);
              goTo(0);
            }}
          >
            {t.theory.again}
          </button>
        </div>
      </div>
    );
  }

  const last = index === lesson.tasks.length - 1;
  const answered = state.status !== 'open';
  return (
    <div className="task" data-testid="task" data-task={task.id}>
      <p className="muted">{t.theory.taskOf(index + 1, lesson.tasks.length)}</p>
      <h3>{text(task.prompt)}</h3>
      <p className="help">{t.theory.how[task.type]}</p>

      {task.type === 'choose-answer' && (
        <div className="task-options" role="group" aria-label={text(task.prompt)}>
          {task.options.map((o, i) => (
            <button
              key={i}
              className="btn"
              disabled={answered}
              onClick={() => input({ type: 'choice', index: i })}
            >
              {state.status === 'correct' && i === task.correct && <span aria-hidden="true">✓ </span>}
              {text(o)}
            </button>
          ))}
        </div>
      )}
      {task.type === 'pick-on-circle' && (
        <Circle value={null} confirm onPick={(key) => input({ type: 'pick', key })} />
      )}
      {task.type === 'play-notes' && !answered && (
        <p className="num" aria-live="polite">
          {t.theory.notesDone(state.step, task.notes.length)}
        </p>
      )}
      {task.type === 'play-chord' && !answered && state.collected.length > 0 && (
        <p className="num" aria-live="polite">
          {t.theory.notesDone(new Set(state.collected.map((m) => m % 12)).size, task.pcs.length)}
        </p>
      )}

      <div role="status" className="task-feedback">
        {answered && (
          <>
            <strong className={state.status === 'correct' ? 'success' : 'warn-text'}>
              <span aria-hidden="true">{state.status === 'correct' ? '✓ ' : '✗ '}</span>
              {state.status === 'correct' ? t.theory.right : t.theory.wrong}
            </strong>{' '}
            {text(task.explain)}
          </>
        )}
      </div>
      {answered && (
        <div className="task-actions">
          {state.status === 'wrong' && (
            <button className="btn" onClick={() => setState(retryTask(state))}>
              {t.theory.retry}
            </button>
          )}
          <button
            className="btn primary"
            onClick={() => {
              if (last) saveCompleted(lesson.id);
              goTo(index + 1);
            }}
          >
            {last ? t.theory.finish : t.theory.nextTask}
          </button>
        </div>
      )}
    </div>
  );
}
