import type { Module } from '../lessons';
import { choose, L, pickTask, same, scaleTask, signatureTask } from './build';

export const circleModule: Module = {
  id: 'circle',
  title: L('Quintenzirkel', 'Circle of fifths'),
  lessons: [
    {
      id: 'circle-signatures',
      title: L('Tonarten und Vorzeichen', 'Keys and signatures'),
      text: [
        L(
          'Der Quintenzirkel ordnet alle zwölf Tonarten. Ein Schritt im Uhrzeigersinn ist eine Quinte aufwärts und bringt ein Kreuz dazu, ein Schritt dagegen eine Quinte abwärts und ein B dazu.',
          'The circle of fifths arranges all twelve keys. One step clockwise is a fifth up and adds a sharp, one step back is a fifth down and adds a flat.',
        ),
        L(
          'Außen stehen die Dur-, innen die Molltonarten. Wähle eine Tonart und schau, was sich ändert. B steht hier international für den Ton, der im Deutschen H heißt.',
          'Major keys are on the outside, minor keys on the inside. Choose a key and watch what changes.',
        ),
      ],
      explore: { kind: 'circle' },
      tasks: [
        signatureTask('sig-a', 'A', [1, 2, 4]),
        signatureTask('sig-eb', 'Eb', [-4, -2, 3]),
        scaleTask('scale-d', 'D', 'major', L('die D-Dur-Tonleiter', 'the D major scale')),
        pickTask(
          'find-4-sharps',
          L('Welche Durtonart hat vier Kreuze?', 'Which major key has four sharps?'),
          'E',
          L(
            'Vier Schritte im Uhrzeigersinn ab C: G, D, A, E. E-Dur hat vier Kreuze.',
            'Four steps clockwise from C: G, D, A, E. E major has four sharps.',
          ),
        ),
      ],
    },
    {
      id: 'circle-relatives',
      title: L('Paralleltonarten', 'Relative keys'),
      text: [
        L(
          'Zu jeder Durtonart gehört eine Molltonart mit denselben Vorzeichen: ihre Paralleltonart. Sie beginnt eine kleine Terz tiefer, auf der sechsten Stufe.',
          'Every major key has a minor key with the same key signature: its relative. It starts a minor third lower, on the sixth degree.',
        ),
        L(
          'Auf dem Kreis liegen Paralleltonarten direkt nebeneinander, Dur außen und Moll innen.',
          'On the circle, relative keys sit right next to each other, major outside and minor inside.',
        ),
      ],
      explore: { kind: 'circle' },
      tasks: [
        pickTask(
          'rel-em',
          L(
            'Finde die Paralleltonart von e-Moll auf dem Kreis.',
            'Find the relative key of E minor on the circle.',
          ),
          'G',
          L(
            'e-Moll und G-Dur haben beide ein Kreuz (F♯). G liegt eine kleine Terz über E.',
            'E minor and G major both have one sharp (F♯). G is a minor third above E.',
          ),
        ),
        pickTask(
          'rel-f',
          L(
            'Finde die Paralleltonart von F-Dur auf dem Kreis.',
            'Find the relative key of F major on the circle.',
          ),
          'Dm',
          L(
            'F-Dur und d-Moll haben beide ein B (B♭). D ist die sechste Stufe von F-Dur.',
            'F major and D minor both have one flat (B♭). D is the sixth degree of F major.',
          ),
        ),
        signatureTask('sig-cm', 'Cm', [0, -1, -2]),
        choose(
          'rel-interval',
          L(
            'Wie weit liegt der Grundton der parallelen Molltonart unter dem der Durtonart?',
            'How far below the major tonic is the tonic of the relative minor?',
          ),
          [
            L('Große Sekunde', 'Major second'),
            L('Kleine Terz', 'Minor third'),
            L('Reine Quinte', 'Perfect fifth'),
          ],
          1,
          L(
            'Eine kleine Terz (drei Halbtöne): von C hinunter zu A.',
            'A minor third (three semitones): from C down to A.',
          ),
        ),
      ],
    },
    {
      id: 'circle-neighbours',
      title: L('Nachbarn und Stufenakkorde', 'Neighbours and scale chords'),
      text: [
        L(
          'Die Nachbarn einer Tonart sind ihre engsten Verwandten: rechts die Dominante (D), links die Subdominante (S). Sie unterscheiden sich nur durch ein Vorzeichen.',
          'The neighbours of a key are its closest relatives: the dominant (D) on the right, the subdominant (S) on the left. They differ by a single accidental.',
        ),
        L(
          'Auf jeder Stufe der Tonleiter lässt sich ein Dreiklang bauen. Römische Ziffern nummerieren die Stufen, große für Dur, kleine für Moll. In Moll steht die fünfte Stufe hier als Durakkord (harmonisches Moll).',
          'A triad can be built on every degree of the scale. Roman numerals number the degrees, upper case for major, lower case for minor. In minor, the fifth degree is shown as a major chord (harmonic minor).',
        ),
      ],
      explore: { kind: 'circle' },
      tasks: [
        pickTask(
          'dom-d',
          L('Finde die Dominanttonart von D-Dur.', 'Find the dominant key of D major.'),
          'A',
          L(
            'Eine Quinte über D liegt A, einen Schritt im Uhrzeigersinn.',
            'A is a fifth above D, one step clockwise.',
          ),
        ),
        pickTask(
          'sub-bb',
          L('Finde die Subdominanttonart von B♭-Dur.', 'Find the subdominant key of B♭ major.'),
          'Eb',
          L(
            'Eine Quinte unter B♭ liegt E♭, einen Schritt gegen den Uhrzeigersinn.',
            'E♭ is a fifth below B♭, one step counter-clockwise.',
          ),
        ),
        choose(
          'deg-g-vi',
          L('Welcher Akkord ist die vi. Stufe in G-Dur?', 'Which chord is the vi degree in G major?'),
          [same('Am'), same('Bm'), same('Em')],
          2,
          L(
            'Die sechste Stufe von G-Dur ist E, der leitereigene Dreiklang darauf ist e-Moll.',
            'The sixth degree of G major is E, and its triad within the scale is E minor.',
          ),
        ),
        choose(
          'deg-quality',
          L('Welche Stufen sind in Dur Durakkorde?', 'Which degrees are major chords in a major key?'),
          [same('I, IV, V'), same('I, ii, V'), same('ii, iii, vi')],
          0,
          L(
            'I, IV und V sind Dur, ii, iii und vi Moll, vii° ist vermindert.',
            'I, IV and V are major, ii, iii and vi are minor, vii° is diminished.',
          ),
        ),
      ],
    },
  ],
};
