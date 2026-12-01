import { useState } from 'react';
import type { Lesson } from '../../../core/theory/lessons';
import { useT } from '../../i18n';
import { Explorer } from './Explorers';
import { TaskRunner } from './TaskRunner';
import { useText } from './useText';

/** Eine Lektion: Erklärung mit interaktivem Teil, dann die Aufgaben. */
export function LessonView({ lesson }: { lesson: Lesson }) {
  const t = useT();
  const text = useText();
  const [tab, setTab] = useState<'explore' | 'tasks'>('explore');
  return (
    <article className="lesson" aria-labelledby="lesson-title">
      <h2 id="lesson-title">{text(lesson.title)}</h2>
      <div className="seg" role="group" aria-label={text(lesson.title)}>
        {(['explore', 'tasks'] as const).map((id) => (
          <button
            key={id}
            className={tab === id ? 'on' : ''}
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
          >
            {t.theory[id]}
          </button>
        ))}
      </div>
      {tab === 'explore' ? (
        <>
          <div className="lesson-text">
            {lesson.text.map((p, i) => (
              <p key={i}>{text(p)}</p>
            ))}
          </div>
          <Explorer explore={lesson.explore} />
        </>
      ) : (
        <TaskRunner lesson={lesson} />
      )}
    </article>
  );
}
