import type { Module } from '../lessons';
import { choose, chordTask, L, same } from './build';

export const functionsModule: Module = {
  id: 'functions',
  title: L('Funktionen und Kadenzen', 'Functions and cadences'),
  lessons: [
    {
      id: 'functions-tsd',
      title: L('Tonika, Subdominante, Dominante', 'Tonic, subdominant, dominant'),
      text: [
        L(
          'Akkorde haben in einer Tonart Aufgaben. Die Tonika (I) ist Ruhe und Zuhause, die Subdominante (IV) geht weg, die Dominante (V) baut Spannung auf, die zurück zur Tonika drängt.',
          'Chords have jobs within a key. The tonic (I) is rest and home, the subdominant (IV) moves away, the dominant (V) builds tension that pushes back to the tonic.',
        ),
        L(
          'Die übrigen Stufen vertreten sie: ii die Subdominante, vii° die Dominante, vi und iii meist die Tonika. Die Farbe der Vorschläge im freien Spiel zeigt dieselben Funktionen.',
          'The other degrees stand in for them: ii for the subdominant, vii° for the dominant, vi and iii usually for the tonic. The colours of the free-play suggestions show the same functions.',
        ),
      ],
      explore: {
        kind: 'progressions',
        items: [
          { label: L('Tonika', 'Tonic'), major: ['I'], minor: ['i'] },
          { label: L('Subdominante', 'Subdominant'), major: ['IV'], minor: ['iv'] },
          { label: L('Dominante', 'Dominant'), major: ['V'], minor: ['V'] },
          {
            label: L('Weg und zurück', 'Away and back'),
            major: ['I', 'IV', 'V', 'I'],
            minor: ['i', 'iv', 'V', 'i'],
          },
        ],
      },
      tasks: [
        choose(
          'fn-v',
          L('Welche Funktion hat G7 in C-Dur?', 'Which function does G7 have in C major?'),
          [L('Tonika', 'Tonic'), L('Subdominante', 'Subdominant'), L('Dominante', 'Dominant')],
          2,
          L(
            'G7 ist die V7. Stufe, die Dominante. Ihr Tritonus B–F löst sich nach C auf.',
            'G7 is the V7 degree, the dominant. Its tritone B–F resolves to C.',
          ),
        ),
        choose(
          'fn-ii',
          L('Welche Funktion hat die ii. Stufe in Dur?', 'Which function does the ii degree have in major?'),
          [L('Tonika', 'Tonic'), L('Subdominante', 'Subdominant'), L('Dominante', 'Dominant')],
          1,
          L(
            'Sie teilt zwei Töne mit der IV. Stufe und vertritt sie: Subdominante.',
            'It shares two notes with IV and stands in for it: subdominant.',
          ),
        ),
        chordTask('play-sub-g', 'C', 'M', L('die Subdominante von G-Dur', 'the subdominant of G major')),
        chordTask('play-dom-d', 'A', 'M', L('die Dominante von D-Dur', 'the dominant of D major')),
      ],
    },
    {
      id: 'functions-cadences',
      title: L('Kadenzen', 'Cadences'),
      text: [
        L(
          'Eine Kadenz ist eine Schlusswendung. V–I ist der authentische Schluss, fest wie ein Punkt. IV–I ist der plagale Schluss, weicher, bekannt vom „Amen“.',
          'A cadence is a way of ending a phrase. V–I is the authentic cadence, firm as a full stop. IV–I is the plagal cadence, softer, known from the “Amen”.',
        ),
        L(
          'Beim Trugschluss folgt auf V nicht die erwartete I, sondern vi (in Moll VI): Die Musik muss weitergehen.',
          'In a deceptive cadence, V is followed not by the expected I but by vi (VI in minor): the music has to go on.',
        ),
      ],
      explore: {
        kind: 'progressions',
        items: [
          { label: L('Authentisch', 'Authentic'), major: ['I', 'V', 'I'], minor: ['i', 'V', 'i'] },
          { label: L('Plagal', 'Plagal'), major: ['I', 'IV', 'I'], minor: ['i', 'iv', 'i'] },
          { label: L('Trugschluss', 'Deceptive'), major: ['I', 'V', 'vi'], minor: ['i', 'V', 'VI'] },
        ],
      },
      tasks: [
        choose(
          'cad-auth',
          L('Welche Folge ist ein authentischer Schluss?', 'Which progression is an authentic cadence?'),
          [same('IV–I'), same('V–I'), same('V–vi')],
          1,
          L('Dominante zu Tonika: V–I.', 'Dominant to tonic: V–I.'),
        ),
        choose(
          'cad-plagal',
          L('Wie heißt die Wendung F–C in C-Dur?', 'What is the progression F–C in C major called?'),
          [
            L('Authentischer Schluss', 'Authentic cadence'),
            L('Plagaler Schluss', 'Plagal cadence'),
            L('Trugschluss', 'Deceptive cadence'),
          ],
          1,
          L(
            'F ist die IV. Stufe: IV–I ist ein plagaler Schluss.',
            'F is the IV degree: IV–I is a plagal cadence.',
          ),
        ),
        chordTask(
          'cad-deceptive',
          'A',
          'm',
          L(
            'den Akkord, der in C-Dur beim Trugschluss auf G folgt',
            'the chord that follows G in a deceptive cadence in C major',
          ),
        ),
        choose(
          'cad-minor',
          L('Wohin führt der Trugschluss in a-Moll?', 'Where does the deceptive cadence lead in A minor?'),
          [same('Am'), same('Dm'), same('F')],
          2,
          L('Auf die VI. Stufe: E (V) nach F (VI).', 'To the VI degree: E (V) to F (VI).'),
        ),
      ],
    },
    {
      id: 'functions-251',
      title: L('Die ii–V–I-Verbindung', 'The ii–V–I progression'),
      text: [
        L(
          'ii–V–I ist die wichtigste Folge im Jazz: Subdominante, Dominante, Tonika, jeweils eine Quinte abwärts. In C-Dur sind das Dm7, G7, Cmaj7, in a-Moll Bm7♭5, E7, Am7.',
          'ii–V–I is the most important progression in jazz: subdominant, dominant, tonic, each a fifth down. In C major that is Dm7, G7, Cmaj7, in A minor Bm7♭5, E7, Am7.',
        ),
        L(
          'Das Prinzip lässt sich auf jede Stufe übertragen: Eine Zwischendominante wie V7/ii (A7 in C-Dur) führt kurz zu Dm. Die Tritonus-Substitution ersetzt V7 durch ♭II7 (D♭7), denn beide teilen dieselben Leittöne.',
          'The idea works for any degree: a secondary dominant such as V7/ii (A7 in C major) briefly leads to Dm. Tritone substitution replaces V7 with ♭II7 (D♭7), because both share the same guide tones.',
        ),
      ],
      explore: {
        kind: 'progressions',
        items: [
          { label: same('ii–V–I'), major: ['ii7', 'V7', 'Imaj7'], minor: ['iiø7', 'V7', 'i7'] },
          {
            label: L('Turnaround', 'Turnaround'),
            major: ['Imaj7', 'vi7', 'ii7', 'V7'],
            minor: ['i7', 'VImaj7', 'iiø7', 'V7'],
          },
          {
            label: L('Mit Zwischendominante', 'With secondary dominant'),
            major: ['Imaj7', 'V7/ii', 'ii7', 'V7', 'Imaj7'],
            minor: ['i7', 'V7/iv', 'iv7', 'V7', 'i7'],
          },
          {
            label: L('Tritonus-Substitution', 'Tritone substitution'),
            major: ['ii7', '♭II7', 'Imaj7'],
            minor: ['iiø7', '♭II7', 'i7'],
          },
        ],
      },
      tasks: [
        choose(
          '251-f',
          L('Wie lautet ii–V–I in F-Dur?', 'What is ii–V–I in F major?'),
          [same('Gm7–C7–Fmaj7'), same('Dm7–G7–Cmaj7'), same('Am7–D7–Gmaj7')],
          0,
          L(
            'Zweite Stufe G (Moll), fünfte Stufe C (Dominante), erste Stufe F.',
            'Second degree G (minor), fifth degree C (dominant), first degree F.',
          ),
        ),
        chordTask('251-dm7', 'D', 'm7', L('die ii7. Stufe von C-Dur', 'the ii7 chord of C major')),
        chordTask('251-v-of-ii', 'A', '7', L('V7/ii in C-Dur', 'V7/ii in C major')),
        choose(
          '251-tritone',
          L(
            'Welcher Akkord ersetzt G7 bei der Tritonus-Substitution?',
            'Which chord replaces G7 in a tritone substitution?',
          ),
          [same('D♭7'), same('D7'), same('A♭7')],
          0,
          L(
            'D♭7, einen Tritonus entfernt. Beide enthalten B (= C♭) und F.',
            'D♭7, a tritone away. Both contain B (= C♭) and F.',
          ),
        ),
      ],
    },
  ],
};
