import type { Module } from '../lessons';
import { choose, chordTask, L, same } from './build';

export const chordsModule: Module = {
  id: 'chords',
  title: L('Akkordaufbau', 'Building chords'),
  lessons: [
    {
      id: 'chords-triads',
      title: L('Dreiklänge', 'Triads'),
      text: [
        L(
          'Ein Dreiklang besteht aus zwei übereinandergestellten Terzen. Große unten, kleine oben ergibt Dur, umgekehrt Moll.',
          'A triad is two stacked thirds. Major below and minor above gives a major chord, the other way round a minor chord.',
        ),
        L(
          'Zwei kleine Terzen ergeben einen verminderten, zwei große einen übermäßigen Dreiklang.',
          'Two minor thirds give a diminished triad, two major thirds an augmented one.',
        ),
      ],
      explore: { kind: 'chords', types: ['M', 'm', 'dim', 'aug'] },
      tasks: [
        chordTask('f-major', 'F', 'M', L('einen F-Dur-Dreiklang', 'an F major triad')),
        chordTask('d-minor', 'D', 'm', L('einen d-Moll-Dreiklang', 'a D minor triad')),
        chordTask('b-dim', 'B', 'dim', L('einen verminderten Dreiklang auf B', 'a B diminished triad')),
        choose(
          'stack-minor',
          L('Wie ist ein Moll-Dreiklang gebaut?', 'How is a minor triad built?'),
          [
            L('Große Terz, dann kleine Terz', 'Major third, then minor third'),
            L('Kleine Terz, dann große Terz', 'Minor third, then major third'),
            L('Zwei kleine Terzen', 'Two minor thirds'),
          ],
          1,
          L(
            'Unten die kleine, darüber die große Terz, zum Beispiel A–C–E.',
            'The minor third below, the major third above, for example A–C–E.',
          ),
        ),
      ],
    },
    {
      id: 'chords-sevenths',
      title: L('Septakkorde', 'Seventh chords'),
      text: [
        L(
          'Eine weitere Terz auf dem Dreiklang macht daraus einen Septakkord. Dur mit großer Septime ist maj7, Dur mit kleiner Septime der Dominantseptakkord (7), Moll mit kleiner Septime m7.',
          'Stack one more third on a triad and you get a seventh chord. Major with a major seventh is maj7, major with a minor seventh is the dominant seventh (7), minor with a minor seventh is m7.',
        ),
        L(
          'Terz und Septime heißen Leittöne: Sie allein verraten schon, um welchen Akkord es geht. Im Jazz reichen deshalb oft diese zwei Töne.',
          'The third and seventh are called guide tones: on their own they already tell you which chord it is. In jazz, those two notes are often enough.',
        ),
      ],
      explore: { kind: 'chords', types: ['maj7', 'm7', '7', 'm7b5', 'dim7'] },
      tasks: [
        chordTask('g7', 'G', '7', L('G7', 'G7')),
        chordTask('cmaj7', 'C', 'maj7', L('Cmaj7', 'Cmaj7')),
        chordTask('am7', 'A', 'm7', L('Am7', 'Am7')),
        {
          type: 'play-chord',
          id: 'guide-g7',
          prompt: L(
            'Spiele nur die zwei Leittöne von G7 (Terz und Septime).',
            'Play only the two guide tones of G7 (third and seventh).',
          ),
          pcs: [11, 5],
          explain: L(
            'B (Terz) und F (Septime). Sie bilden einen Tritonus, der sich nach C und E auflösen will.',
            'B (the third) and F (the seventh). They form a tritone that wants to resolve to C and E.',
          ),
        },
        choose(
          'dom-vs-maj7',
          L('Was unterscheidet C7 von Cmaj7?', 'How does C7 differ from Cmaj7?'),
          [L('Die Terz', 'The third'), L('Die Quinte', 'The fifth'), L('Die Septime', 'The seventh')],
          2,
          L(
            'C7 hat die kleine Septime (B♭), Cmaj7 die große (B).',
            'C7 has the minor seventh (B♭), Cmaj7 the major seventh (B).',
          ),
        ),
      ],
    },
    {
      id: 'chords-inversions',
      title: L('Umkehrungen', 'Inversions'),
      text: [
        L(
          'Liegt nicht der Grundton, sondern die Terz unten, ist es die 1. Umkehrung, mit der Quinte unten die 2. Umkehrung. Der Akkord bleibt derselbe.',
          'If the third rather than the root is at the bottom, the chord is in 1st inversion, with the fifth at the bottom in 2nd inversion. It is still the same chord.',
        ),
        L(
          'Umkehrungen verkürzen die Wege: Von C (C–E–G) nach F in 2. Umkehrung (C–F–A) bleibt der tiefste Ton liegen. Man schreibt sie als Slash-Akkord, hier F/C.',
          'Inversions shorten the distance: moving from C (C–E–G) to F in 2nd inversion (C–F–A), the lowest note stays put. They are written as slash chords, here F/C.',
        ),
      ],
      explore: { kind: 'chords', types: ['M', 'm', '7'], inversions: true },
      tasks: [
        chordTask('c-inv1', 'C', 'M', L('C-Dur in der 1. Umkehrung', 'C major in 1st inversion'), 1),
        chordTask('f-inv2', 'F', 'M', L('F-Dur in der 2. Umkehrung', 'F major in 2nd inversion'), 2),
        chordTask('am-inv1', 'A', 'm', L('a-Moll in der 1. Umkehrung', 'A minor in 1st inversion'), 1),
        choose(
          'slash',
          L('Welcher Ton liegt bei G/B unten?', 'Which note is at the bottom of G/B?'),
          [same('G'), same('B'), same('D')],
          1,
          L(
            'Nach dem Schrägstrich steht der Basston: B, die Terz von G-Dur. Also die 1. Umkehrung.',
            'The note after the slash is the bass: B, the third of G major. So it is the 1st inversion.',
          ),
        ),
      ],
    },
    {
      id: 'chords-sus-power',
      title: L('Sus-Akkorde und Powerchords', 'Sus chords and power chords'),
      text: [
        L(
          'Ein Sus-Akkord ersetzt die Terz durch Quarte (sus4) oder Sekunde (sus2). Er ist weder Dur noch Moll und will sich oft zur Terz auflösen.',
          'A sus chord replaces the third with the fourth (sus4) or second (sus2). It is neither major nor minor and often wants to resolve to the third.',
        ),
        L(
          'Ein Powerchord lässt die Terz ganz weg: nur Grundton und Quinte, zwei Tasten. Im freien Spiel bekommst du ihn im Stil Rock vorgeschlagen. Eine einzelne Terz erkennt die App dagegen nicht als Akkord, denn C–E kann zu C-Dur oder a-Moll gehören.',
          'A power chord leaves out the third altogether: just root and fifth, two keys. In free play, the Rock style suggests them. A third on its own is not recognised as a chord, since C–E could belong to C major or A minor.',
        ),
      ],
      explore: { kind: 'chords', types: ['sus2', 'sus4', '5'] },
      tasks: [
        chordTask('e5', 'E', '5', L('den Powerchord E5', 'the power chord E5')),
        chordTask('dsus4', 'D', 'sus4', L('Dsus4', 'Dsus4')),
        chordTask('asus2', 'A', 'sus2', L('Asus2', 'Asus2')),
        choose(
          'power-mode',
          L('Ist ein Powerchord Dur oder Moll?', 'Is a power chord major or minor?'),
          [L('Dur', 'Major'), L('Moll', 'Minor'), L('Keins von beiden', 'Neither')],
          2,
          L(
            'Ihm fehlt die Terz, die darüber entscheidet. Deshalb passt er über beides.',
            'It lacks the third, which would decide. That is why it fits over both.',
          ),
        ),
      ],
    },
  ],
};
