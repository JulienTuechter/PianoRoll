import type { Module } from '../lessons';
import { choose, L, same, scaleTask } from './build';

export const scalesModule: Module = {
  id: 'scales',
  title: L('Tonleitern und Modi', 'Scales and modes'),
  lessons: [
    {
      id: 'scales-major-minor',
      title: L('Dur und drei Arten Moll', 'Major and three kinds of minor'),
      text: [
        L(
          'Eine Durtonleiter folgt dem Muster Ganz, Ganz, Halb, Ganz, Ganz, Ganz, Halb. Natürliches Moll benutzt die Töne der parallelen Durtonart.',
          'A major scale follows the pattern whole, whole, half, whole, whole, whole, half. Natural minor uses the notes of its relative major.',
        ),
        L(
          'Harmonisches Moll hebt die siebte Stufe an und gewinnt so einen Leitton zum Grundton. Melodisches Moll hebt aufwärts zusätzlich die sechste an, damit kein zu großer Sprung entsteht.',
          'Harmonic minor raises the seventh degree, gaining a leading tone to the root. Melodic minor, going up, also raises the sixth to avoid the wide gap.',
        ),
      ],
      explore: { kind: 'scales', types: ['major', 'natural minor', 'harmonic minor', 'melodic minor'] },
      tasks: [
        scaleTask('g-major', 'G', 'major', L('die G-Dur-Tonleiter', 'the G major scale')),
        scaleTask('a-natural', 'A', 'natural minor', L('natürliches a-Moll', 'A natural minor')),
        scaleTask('a-harmonic', 'A', 'harmonic minor', L('harmonisches a-Moll', 'A harmonic minor')),
        choose(
          'leading-tone',
          L(
            'Was unterscheidet harmonisches von natürlichem Moll?',
            'How does harmonic minor differ from natural minor?',
          ),
          [
            L('Die dritte Stufe ist angehoben', 'The third degree is raised'),
            L('Die siebte Stufe ist angehoben', 'The seventh degree is raised'),
            L('Die zweite Stufe ist tiefer', 'The second degree is lowered'),
          ],
          1,
          L(
            'Die angehobene siebte Stufe liegt einen Halbton unter dem Grundton und macht den V. Akkord zu Dur.',
            'The raised seventh is a semitone below the root and turns the V chord into a major chord.',
          ),
        ),
      ],
    },
    {
      id: 'scales-modes',
      title: L('Kirchentonarten', 'Modes'),
      text: [
        L(
          'Beginnt man die Durtonleiter auf einer anderen Stufe, entsteht eine Kirchentonart: von C ionisch, D dorisch, E phrygisch, F lydisch, G mixolydisch, A äolisch, B lokrisch, alle nur auf weißen Tasten.',
          'Start a major scale on a different degree and you get a mode: C Ionian, D Dorian, E Phrygian, F Lydian, G Mixolydian, A Aeolian, B Locrian, all on white keys only.',
        ),
        L(
          'Jede hat einen charakteristischen Ton: Dorisch ist Moll mit großer Sexte, Mixolydisch Dur mit kleiner Septime, Lydisch Dur mit übermäßiger Quarte.',
          'Each has a characteristic note: Dorian is minor with a major sixth, Mixolydian is major with a minor seventh, Lydian is major with an augmented fourth.',
        ),
      ],
      explore: {
        kind: 'scales',
        types: ['major', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'natural minor', 'locrian'],
      },
      tasks: [
        scaleTask('d-dorian', 'D', 'dorian', L('D dorisch', 'D Dorian')),
        scaleTask('g-mixolydian', 'G', 'mixolydian', L('G mixolydisch', 'G Mixolydian')),
        scaleTask('f-lydian', 'F', 'lydian', L('F lydisch', 'F Lydian')),
        choose(
          'mode-dorian',
          L('Welche Kirchentonart ist Moll mit großer Sexte?', 'Which mode is minor with a major sixth?'),
          [L('Phrygisch', 'Phrygian'), L('Dorisch', 'Dorian'), L('Äolisch', 'Aeolian')],
          1,
          L(
            'Dorisch. Auf D ist die große Sexte das B, in d-Moll wäre es B♭.',
            'Dorian. On D the major sixth is B, in D minor it would be B♭.',
          ),
        ),
      ],
    },
    {
      id: 'scales-penta-blues',
      title: L('Pentatonik und Blues', 'Pentatonic and blues'),
      text: [
        L(
          'Die Pentatonik hat nur fünf Töne und keine Halbtonschritte. Deshalb klingt fast alles gut, was man damit improvisiert.',
          'The pentatonic scale has only five notes and no semitone steps. That is why almost anything you improvise with it sounds good.',
        ),
        L(
          'Die Blues-Tonleiter ist die Moll-Pentatonik plus die Blue Note: die verminderte Quinte zwischen Quarte und Quinte.',
          'The blues scale is the minor pentatonic plus the blue note: the diminished fifth between fourth and fifth.',
        ),
      ],
      explore: { kind: 'scales', types: ['major pentatonic', 'minor pentatonic', 'blues'] },
      tasks: [
        scaleTask(
          'c-major-penta',
          'C',
          'major pentatonic',
          L('die Dur-Pentatonik auf C', 'C major pentatonic'),
        ),
        scaleTask(
          'a-minor-penta',
          'A',
          'minor pentatonic',
          L('die Moll-Pentatonik auf A', 'A minor pentatonic'),
        ),
        scaleTask('a-blues', 'A', 'blues', L('die Blues-Tonleiter auf A', 'the A blues scale')),
        choose(
          'blue-note',
          L('Welcher Ton ist die Blue Note in A?', 'Which note is the blue note in A?'),
          [same('D'), same('E♭'), same('F')],
          1,
          L(
            'E♭, die verminderte Quinte über A, zwischen D und E.',
            'E♭, the diminished fifth above A, between D and E.',
          ),
        ),
      ],
    },
  ],
};
