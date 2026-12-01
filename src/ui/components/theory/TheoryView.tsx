import { useEffect } from 'react';
import { lessonById, lessonForNumeral, LESSONS, MODULES } from '../../../core/theory/lessons';
import { successRate } from '../../../core/theory/progress';
import { useT } from '../../i18n';
import { useTheory } from '../../store/theory-store';
import { closeTheory, loadTheoryProgress, setMarks, stopPlaying } from '../../theory-service';
import { LessonView } from './LessonView';
import { AskedNumeral } from './AskedNumeral';
import { useText } from './useText';

/** Lernmodus „Musiktheorie“: links Module und Lektionen, rechts die gewählte Lektion. */
export default function TheoryView() {
  const t = useT();
  const text = useText();
  const { lessonId, progress, asked } = useTheory();
  // Eine gefragte Stufe bestimmt die Lektion, bis man selbst eine wählt
  const id = lessonId ?? (asked ? lessonForNumeral(asked.numeral) : null);
  const lesson = (id && lessonById(id)) || LESSONS[0];

  useEffect(() => {
    void loadTheoryProgress();
    return () => {
      stopPlaying();
      setMarks({});
    };
  }, []);

  return (
    <section className="theory" aria-label={t.theory.heading}>
      <nav className="theory-nav" aria-label={t.theory.modules}>
        <button className="btn small" onClick={closeTheory}>
          {t.theory.exit}
        </button>
        {MODULES.map((m) => (
          <div key={m.id}>
            <h3>{text(m.title)}</h3>
            <ul>
              {m.lessons.map((l) => {
                const p = progress[l.id];
                const rate = successRate(p);
                return (
                  <li key={l.id}>
                    <button
                      className="lesson-link"
                      aria-current={l.id === lesson?.id ? 'page' : undefined}
                      onClick={() => useTheory.getState().set({ lessonId: l.id, asked: null })}
                    >
                      <span>{text(l.title)}</span>
                      {(p?.completed || rate !== null) && (
                        <span className="lesson-progress">
                          {p?.completed && (
                            <>
                              <span aria-hidden="true">✓</span>
                              <span className="visually-hidden">{t.theory.done}</span>{' '}
                            </>
                          )}
                          {rate !== null && t.theory.rate(t.pct(Math.round(rate * 100)))}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="theory-main">
        {asked && <AskedNumeral numeral={asked.numeral} musicalKey={asked.key} />}
        {lesson && <LessonView key={lesson.id} lesson={lesson} />}
      </div>
    </section>
  );
}
