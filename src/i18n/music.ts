/** Musikbegriffe in der aktuellen Sprache, berechnet aus den sprachneutralen Kerndaten. */
import type { DetectedChord } from '../core/chord-detection/chord';
import type { SurpriseReason } from '../core/harmony-suggestions/surprise';
import { keyTonicName, type MusicalKey } from '../core/key-detection/key';
import { t, type Messages } from '.';

const accidentals = (name: string): string => name.replace('b', '♭').replace('#', '♯');
const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** „C-Dur“ / „C major“, „a-Moll“ / „A minor“ */
export function keyName(k: MusicalKey, m: Messages = t()): string {
  return m.music.key(accidentals(keyTonicName(k)), k.mode === 'minor');
}

/** Tonart aus einer MIDI-Datei („Eb“, scale „minor“) */
export function keySignatureName(tonic: string, minor: boolean, m: Messages = t()): string {
  return m.music.key(accidentals(tonic), minor);
}

/** „Moll-Septakkord, 2. Umkehrung“ / „Minor seventh, 2nd inversion“ */
export function chordDescription(c: DetectedChord, m: Messages = t()): string {
  const quality = c.quality === 'other' && c.typeName ? c.typeName : m.music.quality[c.quality];
  if (c.dyad) {
    const text = c.quality === 'power' ? quality : m.music.twoNotes(quality);
    return capitalize(c.dyad.assumed ? m.music.assumed(text) : text);
  }
  const inv =
    c.inversion < 0
      ? m.music.bassNote(c.bass)
      : c.inversion === 0
        ? m.music.rootPosition
        : m.music.inversion(c.inversion);
  return capitalize(`${quality}, ${inv}`);
}

/** Erklärung zu „Überrasche mich“; Tauschakkorde kommen aus der gleichnamigen Tonart des anderen Geschlechts. */
export function surpriseText(r: SurpriseReason, key: MusicalKey, m: Messages = t()): string {
  if (r.kind === 'secondary') return m.harmony.reasonSecondary(r.target);
  if (r.kind === 'neapolitan') return m.harmony.reasonNeapolitan;
  return m.harmony.reasonBorrowed(
    keyName({ tonicPc: key.tonicPc, mode: key.mode === 'major' ? 'minor' : 'major' }, m),
  );
}
