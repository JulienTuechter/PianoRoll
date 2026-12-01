import { useEffect, useMemo, useState } from 'react';
import { allKeys, keyTonicName, type MusicalKey } from '../../../core/key-detection/key';
import type { Explore } from '../../../core/theory/lessons';
import {
  basicCadence,
  CHORD_TYPES,
  chordFor,
  chordMidis,
  chordNotes,
  circleIndex,
  INTERVALS,
  intervalSemitones,
  keyFacts,
  noteAbove,
  notePc,
  pretty,
  progressionMidis,
  rootMidi,
  SCALES,
  scaleMidis,
  scaleNotes,
  scaleTypePcs,
  type ChordType,
  type IntervalId,
  type ScaleType,
} from '../../../core/theory/music';
import { keyName } from '../../../i18n/music';
import type { TheoryMarks } from '../../harmony-service';
import { useT } from '../../i18n';
import { useTheory } from '../../store/theory-store';
import { playSequence, practiceInKey, setMarks, stopPlaying } from '../../theory-service';
import { Circle } from './Circle';
import { useText } from './useText';

const NOTE_MS = 340;
const CHORD_MS = 900;
const ROOTS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

/** Interaktiver Teil einer Lektion */
export function Explorer({ explore }: { explore: Explore }) {
  switch (explore.kind) {
    case 'circle':
      return <CircleExplorer />;
    case 'intervals':
      return <IntervalExplorer />;
    case 'scales':
      return <ScaleExplorer types={explore.types} />;
    case 'chords':
      return <ChordExplorer types={explore.types} inversions={explore.inversions ?? false} />;
    case 'progressions':
      return <ProgressionExplorer items={explore.items} />;
  }
}

/** Markierungen auf der Klaviatur, solange der interaktive Teil sichtbar ist */
function useMarks(marks: TheoryMarks): void {
  useEffect(() => {
    stopPlaying();
    setMarks(marks);
    return () => {
      stopPlaying();
      setMarks({});
    };
  }, [marks]);
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { id: T; text: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="choice" role="group" aria-label={label}>
      <span className="muted">{label}</span>
      <div className="task-options">
        {options.map((o) => (
          <button
            key={o.id}
            className={`btn small${o.id === value ? ' active' : ''}`}
            aria-pressed={o.id === value}
            onClick={() => onChange(o.id)}
          >
            {o.text}
          </button>
        ))}
      </div>
    </div>
  );
}

function RootSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const t = useT();
  return (
    <label className="field">
      {t.theory.root}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {ROOTS.map((r) => (
          <option key={r} value={r}>
            {pretty(r)}
          </option>
        ))}
      </select>
    </label>
  );
}

function CircleExplorer() {
  const t = useT();
  const key = useTheory((s) => s.key);
  const f = useMemo(() => keyFacts(key), [key]);
  const marks = useMemo<TheoryMarks>(() => ({ scalePcs: f.scale.map(notePc) }), [f]);
  useMarks(marks);
  const cadence = basicCadence(key);
  const names = (list: readonly string[]) => list.map(pretty).join(' ');
  const relative = t.music.key(pretty(f.relativeName), f.relative.mode === 'minor');

  return (
    <div className="circle-explorer">
      <Circle
        value={key}
        hints
        center={f.signature === 0 ? '♮' : `${Math.abs(f.signature)} ${f.signature > 0 ? '♯' : '♭'}`}
        onPick={(k) => useTheory.getState().set({ key: k })}
      />
      <div className="circle-facts" data-testid="key-facts">
        <h3 aria-live="polite">{keyName(key, t)}</h3>
        {circleIndex(key) === 6 && (
          <p className="help">
            {t.theory.enharmonic(key.mode === 'major' ? t.music.key('G♭', false) : t.music.key('D♯', true))}
          </p>
        )}
        <div className="task-actions">
          <button
            className="btn"
            onClick={() =>
              playSequence(
                scaleMidis(f.tonic, key.mode === 'major' ? 'major' : 'natural minor').map((m) => [m]),
                NOTE_MS,
                marks,
              )
            }
          >
            {t.theory.playScale}
          </button>
          <button
            className="btn"
            onClick={() => playSequence(progressionMidis(key, cadence), CHORD_MS, marks)}
          >
            {t.theory.playCadence(cadence.join('–'))}
          </button>
          <button className="btn primary" onClick={() => practiceInKey(key)} title={t.theory.practiceTitle}>
            {t.theory.practice}
          </button>
        </div>
        <dl className="facts">
          <dt>{t.theory.signature}</dt>
          <dd data-testid="signature">{t.theory.signatureText(f.signature, names(f.accidentals))}</dd>
          <dt>{t.theory.relative}</dt>
          <dd>{relative}</dd>
          <dt>{t.theory.neighbours}</dt>
          <dd>{t.theory.neighboursText(keyName(f.dominant, t), keyName(f.subdominant, t))}</dd>
          <dt>{t.theory.scaleNotes}</dt>
          <dd>{names(f.scale)}</dd>
        </dl>
        <table className="degrees">
          <caption>{t.theory.degrees}</caption>
          <thead>
            <tr>
              <th scope="col">{t.theory.colNumeral}</th>
              <th scope="col">{t.theory.colChord}</th>
              <th scope="col">{t.theory.colFn}</th>
            </tr>
          </thead>
          <tbody>
            {f.degrees.map((d) => (
              <tr key={d.numeral}>
                <th scope="row">{d.numeral}</th>
                <td>
                  <button
                    className="btn small ghost"
                    onClick={() => playSequence(progressionMidis(key, [d.numeral]), CHORD_MS, marks)}
                  >
                    {pretty(d.symbol)}
                  </button>
                </td>
                <td>
                  <abbr title={t.theory.fn[d.fn]}>{t.theory.fnShort[d.fn]}</abbr>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function IntervalExplorer() {
  const t = useT();
  const text = useText();
  const [root, setRoot] = useState('C');
  const [id, setId] = useState<IntervalId>('5P');
  const midis = useMemo(() => {
    const low = rootMidi(notePc(root));
    return [low, low + intervalSemitones(id)];
  }, [root, id]);
  const marks = useMemo<TheoryMarks>(() => ({ ghost: midis }), [midis]);
  useMarks(marks);
  return (
    <div className="explorer">
      <RootSelect value={root} onChange={setRoot} />
      <Choice
        label={t.theory.interval}
        value={id}
        options={INTERVALS.map((i) => ({ id: i.id, text: text(i) }))}
        onChange={setId}
      />
      <p aria-live="polite">
        <strong>
          {pretty(root)} – {pretty(noteAbove(root, id))}
        </strong>
        , {t.theory.semitones(intervalSemitones(id))}
      </p>
      <button
        className="btn"
        onClick={() => playSequence([[midis[0]!], [midis[1]!], midis], NOTE_MS * 2, marks)}
      >
        {t.theory.play}
      </button>
    </div>
  );
}

function ScaleExplorer({ types }: { types: readonly ScaleType[] }) {
  const t = useT();
  const text = useText();
  const [root, setRoot] = useState('C');
  const [type, setType] = useState<ScaleType>(types[0] ?? 'major');
  const marks = useMemo<TheoryMarks>(() => ({ scalePcs: scaleTypePcs(root, type) }), [root, type]);
  useMarks(marks);
  return (
    <div className="explorer">
      <RootSelect value={root} onChange={setRoot} />
      <Choice
        label={t.theory.scale}
        value={type}
        options={types.map((id) => ({ id, text: text(SCALES[id]) }))}
        onChange={setType}
      />
      <p aria-live="polite">
        <span className="muted">{t.theory.notesLabel}</span>{' '}
        <strong>{[...scaleNotes(root, type), root].map(pretty).join(' ')}</strong>
      </p>
      <button
        className="btn"
        onClick={() =>
          playSequence(
            scaleMidis(root, type).map((m) => [m]),
            NOTE_MS,
            marks,
          )
        }
      >
        {t.theory.playScale}
      </button>
    </div>
  );
}

function ChordExplorer({ types, inversions }: { types: readonly ChordType[]; inversions: boolean }) {
  const t = useT();
  const text = useText();
  const [root, setRoot] = useState('C');
  const [type, setType] = useState<ChordType>(types[0] ?? 'M');
  const [inv, setInv] = useState(0);
  const notes = chordNotes(root, type);
  const inversion = inversions ? Math.min(inv, notes.length - 1) : 0;
  const midis = useMemo(() => chordMidis(root, type, inversion), [root, type, inversion]);
  const marks = useMemo<TheoryMarks>(() => ({ ghost: midis }), [midis]);
  useMarks(marks);
  const ordered = [...notes.slice(inversion), ...notes.slice(0, inversion)];
  return (
    <div className="explorer">
      <RootSelect value={root} onChange={setRoot} />
      <Choice
        label={t.theory.chord}
        value={type}
        options={types.map((id) => ({ id, text: text(CHORD_TYPES[id]) }))}
        onChange={setType}
      />
      {inversions && (
        <Choice
          label={t.theory.position}
          value={String(inversion)}
          options={notes.map((_, i) => ({
            id: String(i),
            text: i === 0 ? t.music.rootPosition : t.music.inversion(i),
          }))}
          onChange={(v) => setInv(Number(v))}
        />
      )}
      <p aria-live="polite">
        <span className="muted">{t.theory.notesLabel}</span> <strong>{ordered.map(pretty).join(' ')}</strong>
      </p>
      <button
        className="btn"
        onClick={() => playSequence([...midis.map((m) => [m]), midis], NOTE_MS * 1.5, marks)}
      >
        {t.theory.play}
      </button>
    </div>
  );
}

const NO_MARKS: TheoryMarks = {};

function ProgressionExplorer({ items }: { items: Extract<Explore, { kind: 'progressions' }>['items'] }) {
  const t = useT();
  const text = useText();
  const key = useTheory((s) => s.key);
  const [index, setIndex] = useState(0);
  const item = items[index];
  const numerals = item?.[key.mode] ?? [];
  useMarks(NO_MARKS);
  const play = (k: MusicalKey, ns: readonly string[]) =>
    playSequence(progressionMidis(k, ns), CHORD_MS, NO_MARKS);
  return (
    <div className="explorer">
      <label className="field">
        {t.common.key}
        <select
          value={`${key.tonicPc}-${key.mode}`}
          onChange={(e) => {
            const k = allKeys().find((x) => `${x.tonicPc}-${x.mode}` === e.target.value);
            if (k) useTheory.getState().set({ key: k });
          }}
        >
          {allKeys().map((k) => (
            <option key={keyTonicName(k) + k.mode} value={`${k.tonicPc}-${k.mode}`}>
              {keyName(k, t)}
            </option>
          ))}
        </select>
      </label>
      <Choice
        label={t.theory.progression}
        value={String(index)}
        options={items.map((it, i) => ({ id: String(i), text: text(it.label) }))}
        onChange={(v) => {
          setIndex(Number(v));
          play(key, items[Number(v)]?.[key.mode] ?? []);
        }}
      />
      <ol className="progression" aria-live="polite">
        {numerals.map((n, i) => {
          const c = chordFor(key, n);
          return (
            <li key={i}>
              <span className="chip-symbol">{pretty(c.symbol)}</span>{' '}
              <span className="chip-numeral">{n}</span> <span>{t.theory.fn[c.fn]}</span>
            </li>
          );
        })}
      </ol>
      <button className="btn" onClick={() => play(key, numerals)}>
        {t.theory.play}
      </button>
    </div>
  );
}
