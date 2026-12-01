import type { Module } from '../lessons';
import { choose, intervalTask, L, same } from './build';

export const intervalsModule: Module = {
  id: 'intervals',
  title: L('Intervalle', 'Intervals'),
  lessons: [
    {
      id: 'intervals-names',
      title: L('Namen und Halbtöne', 'Names and semitones'),
      text: [
        L(
          'Ein Intervall ist der Abstand zweier Töne. Gemessen wird in Halbtönen: von einer Taste zur direkt benachbarten, egal ob weiß oder schwarz.',
          'An interval is the distance between two notes. It is measured in semitones: from one key to the one right next to it, white or black.',
        ),
        L(
          'Sekunde, Terz, Sexte und Septime gibt es klein und groß, Quarte, Quinte und Oktave heißen rein. Der Tritonus liegt mit sechs Halbtönen genau in der Mitte der Oktave.',
          'Seconds, thirds, sixths and sevenths come in minor and major, fourths, fifths and octaves are called perfect. The tritone, six semitones, splits the octave exactly in half.',
        ),
      ],
      explore: { kind: 'intervals' },
      tasks: [
        choose(
          'semi-p5',
          L('Wie viele Halbtöne hat eine reine Quinte?', 'How many semitones are in a perfect fifth?'),
          [same('5'), same('6'), same('7'), same('8')],
          2,
          L('Sieben, zum Beispiel C bis G.', 'Seven, for example C to G.'),
        ),
        choose(
          'semi-m3',
          L('Welches Intervall hat drei Halbtöne?', 'Which interval has three semitones?'),
          [
            L('Große Sekunde', 'Major second'),
            L('Kleine Terz', 'Minor third'),
            L('Große Terz', 'Major third'),
          ],
          1,
          L(
            'Die kleine Terz, zum Beispiel A bis C. Die große hat vier.',
            'The minor third, for example A to C. The major third has four.',
          ),
        ),
        choose(
          'name-cf',
          L('Wie heißt das Intervall von C hinauf zu F?', 'What is the interval from C up to F?'),
          [L('Reine Quarte', 'Perfect fourth'), L('Tritonus', 'Tritone'), L('Reine Quinte', 'Perfect fifth')],
          0,
          L(
            'Fünf Halbtöne: eine reine Quarte. Der Tritonus wäre C bis F♯.',
            'Five semitones: a perfect fourth. The tritone would be C to F♯.',
          ),
        ),
        choose(
          'name-ce',
          L('Woran hört man, ob ein Akkord Dur oder Moll ist?', 'What makes a chord major or minor?'),
          [L('An der Quinte', 'The fifth'), L('An der Terz', 'The third'), L('An der Oktave', 'The octave')],
          1,
          L(
            'Große Terz über dem Grundton: Dur. Kleine Terz: Moll.',
            'A major third above the root: major. A minor third: minor.',
          ),
        ),
      ],
    },
    {
      id: 'intervals-play',
      title: L('Intervalle spielen', 'Playing intervals'),
      text: [
        L(
          'Zähl vom unteren Ton aus Halbton für Halbton nach oben. Mit der Zeit erkennst du die Griffe: Eine Quinte liegt fast immer auf zwei gleichfarbigen Tasten.',
          'Count up from the lower note, semitone by semitone. Over time you will recognise the shapes: a fifth almost always falls on two keys of the same colour.',
        ),
        L(
          'Die Ausnahmen sind B–F♯ und B♭–F: hier mischt sich Weiß mit Schwarz.',
          'The exceptions are B–F♯ and B♭–F, which mix white and black.',
        ),
      ],
      explore: { kind: 'intervals' },
      tasks: [
        intervalTask('play-c-5', 'C', '5P', L('eine reine Quinte', 'a perfect fifth')),
        intervalTask('play-d-3', 'D', '3M', L('eine große Terz', 'a major third')),
        intervalTask('play-e-3', 'E', '3m', L('eine kleine Terz', 'a minor third')),
        intervalTask('play-a-7', 'A', '7m', L('eine kleine Septime', 'a minor seventh')),
        intervalTask('play-b-5', 'B', '5P', L('eine reine Quinte', 'a perfect fifth')),
      ],
    },
  ],
};
