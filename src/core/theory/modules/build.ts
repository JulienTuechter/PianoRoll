/** Bausteine für Lektionen: Antworten werden berechnet (tonal), nur die Texte stehen in den Modulen. */
import {
  chordNotes,
  key,
  keyFacts,
  keyText,
  noteAbove,
  notePc,
  pretty,
  scaleTypePcs,
  scaleNotes,
  type ChordType,
  type IntervalId,
  type LocalText,
  type ScaleType,
} from '../music';
import type { ChooseTask, PickOnCircleTask, PlayChordTask, PlayNotesTask } from '../task';

export const L = (de: string, en: string): LocalText => ({ de, en });

/** Gleicher Text in beiden Sprachen (Notennamen, Akkordsymbole, Zahlen) */
export const same = (s: string): LocalText => L(s, s);

export function choose(
  id: string,
  prompt: LocalText,
  options: readonly LocalText[],
  correct: number,
  explain: LocalText,
): ChooseTask {
  return { type: 'choose-answer', id, prompt, options, correct, explain };
}

const list = (names: readonly string[]): string => names.map(pretty).join(', ');

function countText(signature: number): LocalText {
  const n = Math.abs(signature);
  if (n === 0) return L('Keine Vorzeichen', 'No accidentals');
  return signature > 0
    ? L(`${n} Kreuz${n > 1 ? 'e' : ''} (♯)`, `${n} sharp${n > 1 ? 's' : ''} (♯)`)
    : L(`${n} B${n > 1 ? 's' : ''} (♭)`, `${n} flat${n > 1 ? 's' : ''} (♭)`);
}

/** „Wie viele Vorzeichen hat A-Dur?“ – die richtige Antwort wird zwischen die falschen einsortiert. */
export function signatureTask(id: string, keyName: string, wrong: readonly number[]): ChooseTask {
  const f = keyFacts(key(keyName));
  const kt = keyText(f.key);
  const counts = [...wrong, f.signature].sort((a, b) => a - b);
  const names = list(f.accidentals);
  return choose(
    id,
    L(`Wie viele Vorzeichen hat ${kt.de}?`, `How many accidentals does ${kt.en} have?`),
    counts.map(countText),
    counts.indexOf(f.signature),
    f.signature === 0
      ? L(`${kt.de} kommt ohne Vorzeichen aus.`, `${kt.en} needs no accidentals.`)
      : L(
          `${kt.de} hat ${countText(f.signature).de}: ${names}.`,
          `${kt.en} has ${countText(f.signature).en}: ${names}.`,
        ),
  );
}

export function scaleTask(id: string, tonic: string, type: ScaleType, name: LocalText): PlayNotesTask {
  const pcs = scaleTypePcs(tonic, type);
  const names = list([...scaleNotes(tonic, type), tonic]);
  return {
    type: 'play-notes',
    id,
    prompt: L(
      `Spiele ${name.de} aufwärts, von Grundton bis Grundton.`,
      `Play ${name.en} upwards, from root to root.`,
    ),
    notes: [...pcs, pcs[0]!],
    explain: L(`Die Töne: ${names}.`, `The notes: ${names}.`),
  };
}

export function intervalTask(id: string, root: string, iv: IntervalId, name: LocalText): PlayNotesTask {
  const top = noteAbove(root, iv);
  return {
    type: 'play-notes',
    id,
    prompt: L(
      `Spiele ${pretty(root)} und darüber ${name.de}.`,
      `Play ${pretty(root)}, then ${name.en} above it.`,
    ),
    notes: [notePc(root), notePc(top)],
    explain: L(
      `Über ${pretty(root)} liegt dieses Intervall auf ${pretty(top)}.`,
      `Above ${pretty(root)}, this interval lands on ${pretty(top)}.`,
    ),
  };
}

export function chordTask(
  id: string,
  root: string,
  type: ChordType,
  name: LocalText,
  inversion = 0,
): PlayChordTask {
  const notes = chordNotes(root, type);
  const bass = notes[inversion]!;
  return {
    type: 'play-chord',
    id,
    prompt: L(`Spiele ${name.de}.`, `Play ${name.en}.`),
    pcs: notes.map(notePc),
    ...(inversion > 0 ? { bassPc: notePc(bass) } : {}),
    explain:
      inversion > 0
        ? L(
            `Die Töne ${list(notes)}, mit ${pretty(bass)} als tiefstem Ton.`,
            `The notes ${list(notes)}, with ${pretty(bass)} at the bottom.`,
          )
        : L(`Die Töne: ${list(notes)}.`, `The notes: ${list(notes)}.`),
  };
}

export function pickTask(
  id: string,
  prompt: LocalText,
  target: string,
  explain: LocalText,
): PickOnCircleTask {
  return { type: 'pick-on-circle', id, prompt, target: key(target), explain };
}
