// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { toMusicXml } from '../export/musicxml';
import { loadMidiFile } from '../midi-file-loader/load';
import { buildNotation } from '../notation-builder/notation';
import { buildMeasures, TempoMap } from '../note-event-model/tempo-map';
import type { Hand, NoteEvent } from '../note-event-model/types';
import {
  convertMusicXml,
  detectScoreFormat,
  musicXmlToMidi,
  MusicXmlError,
  playbackOrder,
  type MeasureFlow,
} from './musicxml';

const PPQ = 480;

function score(parts: string, partList?: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0">
  <work><work-title>Testfuge</work-title></work>
  <part-list>${partList ?? '<score-part id="P1"><part-name>Piano</part-name></score-part>'}</part-list>
  ${parts}
</score-partwise>`;
}

const note = (step: string, octave: number, dur: number, extra = '') =>
  `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${dur}</duration>${extra}</note>`;
const rest = (dur: number, extra = '') => `<note><rest/><duration>${dur}</duration>${extra}</note>`;
const attrs = (extra = '') =>
  `<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>${extra}</attributes>`;

function load(xml: string) {
  return loadMidiFile(convertMusicXml(xml).bytes);
}

describe('MusicXML-Import', () => {
  it('liest Noten, Akkorde, Pausen, Titel und Tempo', () => {
    const xml = score(`<part id="P1">
      <measure number="1">${attrs()}
        <direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>90</per-minute></metronome></direction-type></direction>
        ${note('C', 4, 1)}${note('E', 4, 1, '<chord/>')}${note('G', 4, 1, '<chord/>')}${rest(1)}${note('D', 5, 2)}
      </measure></part>`);
    const conv = convertMusicXml(xml);
    expect(conv.title).toBe('Testfuge');
    const song = loadMidiFile(conv.bytes);
    expect(song.tempos[0]?.bpm).toBeCloseTo(90, 0);
    expect(song.notes.map((n) => [n.midi, n.startTick, n.durationTicks])).toEqual([
      [60, 0, PPQ],
      [64, 0, PPQ],
      [67, 0, PPQ],
      [74, 2 * PPQ, 2 * PPQ],
    ]);
  });

  it('teilt ein Klaviersystem in rechte und linke Hand und beachtet backup', () => {
    const xml = score(`<part id="P1">
      <measure number="1">${attrs('<staves>2</staves>')}
        ${note('E', 5, 4, '<staff>1</staff>')}
        <backup><duration>4</duration></backup>
        ${note('C', 3, 2, '<staff>2</staff>')}${note('G', 2, 2, '<staff>2</staff>')}
      </measure></part>`);
    const song = load(xml);
    const right = song.tracks.find((t) => t.handAssignment === 'right');
    const left = song.tracks.find((t) => t.handAssignment === 'left');
    expect(right?.name).toBe('Piano (RH)');
    expect(left?.name).toBe('Piano (LH)');
    const lh = song.notes.filter((n) => n.hand === 'left').map((n) => [n.midi, n.startTick]);
    expect(lh).toEqual([
      [48, 0],
      [43, 2 * PPQ],
    ]);
    // Ein hoher Ton im unteren System bleibt trotzdem links
    expect(song.notes.find((n) => n.midi === 76)?.hand).toBe('right');
  });

  it('verbindet Haltebögen über Taktgrenzen', () => {
    const xml = score(`<part id="P1">
      <measure number="1">${attrs()}${rest(2)}${note('A', 4, 2, '<tie type="start"/>')}</measure>
      <measure number="2">${note('A', 4, 2, '<tie type="stop"/>')}${rest(2)}</measure></part>`);
    const song = load(xml);
    expect(song.notes).toHaveLength(1);
    expect(song.notes[0]).toMatchObject({ midi: 69, startTick: 2 * PPQ, durationTicks: 4 * PPQ });
  });

  it('führt Wiederholungen mit Volten aus', () => {
    const bar = (n: number, step: string, barlines = '') =>
      `<measure number="${n}">${n === 1 ? attrs() : ''}${barlines}${note(step, 4, 4)}</measure>`;
    const xml = score(`<part id="P1">
      ${bar(1, 'C', '<barline location="left"><repeat direction="forward"/></barline>')}
      <measure number="2"><barline location="left"><ending number="1" type="start"/></barline>${note('D', 4, 4)}
        <barline location="right"><ending number="1" type="stop"/><repeat direction="backward"/></barline></measure>
      <measure number="3"><barline location="left"><ending number="2" type="start"/></barline>${note('E', 4, 4)}
        <barline location="right"><ending number="2" type="discontinue"/></barline></measure>
      ${bar(4, 'F')}</part>`);
    expect(load(xml).notes.map((n) => n.midi)).toEqual([60, 62, 60, 64, 65]);
  });

  it('berechnet die Spielreihenfolge für mehrfache Wiederholungen', () => {
    const m = (o: Partial<Parameters<typeof playbackOrder>[0][number]> = {}) => ({
      forwardRepeat: false,
      backwardRepeat: null,
      ending: null,
      endingStops: false,
      ...o,
    });
    expect(playbackOrder([m(), m({ backwardRepeat: 3 }), m()])).toEqual([0, 1, 0, 1, 0, 1, 2]);
    expect(
      playbackOrder([m(), m({ forwardRepeat: true }), m({ backwardRepeat: 2 }), m({ backwardRepeat: 2 })]),
    ).toEqual([0, 1, 2, 1, 2, 3, 3]);
  });

  describe('Sprünge', () => {
    const m = (o: Partial<MeasureFlow> = {}): MeasureFlow => ({
      forwardRepeat: false,
      backwardRepeat: null,
      ending: null,
      endingStops: false,
      ...o,
    });

    it('D.C. al Fine', () => {
      expect(playbackOrder([m(), m({ fine: true }), m(), m({ daCapo: true })])).toEqual([0, 1, 2, 3, 0, 1]);
    });

    it('D.S. al Coda mit benannten Marken', () => {
      const order = playbackOrder([
        m(),
        m({ segno: 's1' }),
        m({ toCoda: 'c1' }),
        m(),
        m({ dalSegno: 's1' }),
        m({ coda: 'c1' }),
        m(),
      ]);
      expect(order).toEqual([0, 1, 2, 3, 4, 1, 2, 5, 6]);
    });

    it('ohne Fine läuft D.C. bis zum Schluss und springt nur einmal', () => {
      expect(playbackOrder([m(), m({ daCapo: true })])).toEqual([0, 1, 0, 1]);
    });

    it('spielt nach dem Sprung keine Wiederholung und nur die letzte Volta', () => {
      const order = playbackOrder([
        m(),
        m({ ending: [1], endingStops: true, backwardRepeat: 2 }),
        m({ ending: [2], endingStops: true }),
        m({ daCapo: true }),
      ]);
      expect(order).toEqual([0, 1, 0, 2, 3, 0, 2, 3]);
    });
  });

  it('liest Sprünge aus <sound> und aus reinem Text', () => {
    const bar = (step: string, dirs = '') => `<measure>${dirs}${note(step, 4, 4)}</measure>`;
    const dir = (inner: string, snd = '') =>
      `<direction><direction-type>${inner}</direction-type>${snd}</direction>`;
    // A [Segno] B [To Coda] C [D.S. al Coda] D(Coda)
    const withSound = score(`<part id="P1">
      <measure>${attrs()}${note('C', 4, 4)}</measure>
      ${bar('D', dir('<segno/>', '<sound segno="segno"/>'))}
      ${bar('E', dir('<words>To Coda</words>', '<sound tocoda="coda"/>'))}
      ${bar('F', dir('<words>D.S. al Coda</words>', '<sound dalsegno="segno"/>'))}
      ${bar('G', dir('<coda/>', '<sound coda="coda"/>'))}</part>`);
    expect(load(withSound).notes.map((n) => n.midi)).toEqual([60, 62, 64, 65, 62, 64, 67]);

    const wordsOnly = score(`<part id="P1">
      <measure>${attrs()}${note('C', 4, 4)}</measure>
      ${bar('D', dir('<words>Fine</words>'))}
      ${bar('E', dir('<words>D.C. al Fine</words>'))}</part>`);
    expect(load(wordsOnly).notes.map((n) => n.midi)).toEqual([60, 62, 64, 60, 62]);
  });

  it('setzt Auftakte als eigene Taktart, damit die Taktstriche stimmen', () => {
    const xml = score(`<part id="P1">
      <measure number="0" implicit="yes">${attrs()}${note('G', 4, 1)}</measure>
      <measure number="1">${note('C', 5, 4)}</measure></part>`);
    const song = load(xml);
    expect(song.timeSignatures.map((t) => [t.tick, t.numerator, t.denominator, t.measure])).toEqual([
      [0, 1, 4, 0],
      [PPQ, 4, 4, 1],
    ]);
    expect(song.notes[1]?.startTick).toBe(PPQ);
  });

  it('beachtet Transposition, Tonart, Dynamik und Pedal', () => {
    const xml = score(`<part id="P1">
      <measure number="1"><attributes><divisions>2</divisions><key><fifths>-3</fifths><mode>minor</mode></key>
        <time><beats>3</beats><beat-type>4</beat-type></time><transpose><chromatic>-2</chromatic></transpose></attributes>
        <direction><direction-type><dynamics><pp/></dynamics></direction-type></direction>
        <direction><direction-type><pedal type="start"/></direction-type></direction>
        ${note('D', 5, 2)}
        <direction><direction-type><dynamics><ff/></dynamics></direction-type></direction>
        ${note('E', 5, 2)}
        <direction><direction-type><pedal type="stop"/></direction-type></direction>
        ${rest(2)}
      </measure></part>`);
    const song = load(xml);
    expect(song.keySignatures[0]).toMatchObject({ key: 'C', scale: 'minor' });
    expect(song.timeSignatures[0]).toMatchObject({ numerator: 3, denominator: 4 });
    expect(song.notes.map((n) => n.midi)).toEqual([72, 74]);
    expect(song.notes[0]!.velocity).toBeLessThan(song.notes[1]!.velocity);
    expect(song.pedals).toEqual([{ startTick: 0, endTick: 2 * PPQ }]);
  });

  it('überspringt Vorschlagsnoten, Stichnoten und Schlagzeug', () => {
    const xml = score(
      `<part id="P1"><measure number="1">${attrs()}
        <note><grace/><pitch><step>B</step><octave>4</octave></pitch></note>${note('C', 5, 2)}
        <note><cue/><pitch><step>D</step><octave>5</octave></pitch><duration>2</duration></note></measure></part>
      <part id="P2"><measure number="1">${attrs()}
        <note><unpitched><display-step>E</display-step><display-octave>4</display-octave></unpitched><duration>4</duration></note></measure></part>`,
      `<score-part id="P1"><part-name>Piano</part-name></score-part>
       <score-part id="P2"><part-name>Drums</part-name><midi-instrument id="P2-I1"><midi-channel>10</midi-channel></midi-instrument></score-part>`,
    );
    const song = load(xml);
    expect(song.notes.map((n) => n.midi)).toEqual([72]);
  });

  it('liest score-timewise', () => {
    const xml = `<score-timewise><part-list><score-part id="P1"><part-name>Flöte</part-name></score-part></part-list>
      <measure number="1"><part id="P1">${attrs()}${note('F', 5, 4)}</part></measure>
      <measure number="2"><part id="P1">${note('G', 5, 4)}</part></measure></score-timewise>`;
    const song = load(xml);
    expect(song.tracks[0]?.name).toBe('Flöte');
    expect(song.notes.map((n) => [n.midi, n.startTick])).toEqual([
      [77, 0],
      [79, 4 * PPQ],
    ]);
  });

  it('meldet kaputtes XML und fremde Dokumente', () => {
    expect(() => convertMusicXml('<score-partwise><part')).toThrow(MusicXmlError);
    expect(() => convertMusicXml('<html></html>')).toThrow(/Wurzelelement/);
  });

  it('erkennt das Dateiformat', () => {
    const enc = new TextEncoder();
    expect(detectScoreFormat('a.mid', enc.encode('MThd....'))).toBe('midi');
    expect(detectScoreFormat('a.xml', enc.encode('<?xml?><score-partwise>'))).toBe('musicxml');
    expect(detectScoreFormat('noext', enc.encode('<?xml?>\n<!DOCTYPE x>\n<score-partwise>'))).toBe(
      'musicxml',
    );
    expect(detectScoreFormat('a.txt', enc.encode('hello'))).toBeNull();
  });

  it('entpackt komprimiertes MusicXML (.mxl)', async () => {
    const xml = score(`<part id="P1"><measure number="1">${attrs()}${note('B', 3, 4)}</measure></part>`);
    const container = `<container><rootfiles><rootfile full-path="score/main.musicxml"/></rootfiles></container>`;
    const zip = await makeZip([
      { name: 'META-INF/container.xml', data: new TextEncoder().encode(container), deflate: false },
      { name: 'score/main.musicxml', data: new TextEncoder().encode(xml), deflate: true },
    ]);
    expect(detectScoreFormat('x.mxl', zip)).toBe('musicxml');
    const conv = await musicXmlToMidi(zip);
    expect(loadMidiFile(conv.bytes).notes.map((n) => n.midi)).toEqual([59]);
  });
});

describe('Rundreise mit dem eigenen MusicXML-Export', () => {
  it('liefert dieselben Noten, Hände, Tonart und dasselbe Tempo zurück', () => {
    const n = (midi: number, startTick: number, durationTicks: number, hand: Hand = 'right'): NoteEvent => ({
      id: `${midi}-${startTick}`,
      midi,
      startTick,
      durationTicks,
      startSec: 0,
      durationSec: 0,
      velocity: 0.7,
      hand,
      track: 0,
    });
    const tempo = new TempoMap(PPQ, [{ tick: 0, bpm: 100 }]);
    const measures = buildMeasures(PPQ, [{ tick: 0, numerator: 3, denominator: 4 }], tempo, 2 * 1440 - 1);
    const key = { tonicPc: 9, mode: 'minor' as const };
    const notes = [
      n(69, 0, 480),
      n(72, 480, 480),
      n(76, 960, 1440), // über den Taktstrich gebunden
      n(45, 0, 1440, 'left'),
      n(52, 1440, 720, 'left'),
      n(57, 1440, 720, 'left'),
      n(55, 2160, 720, 'left'),
    ];
    const xml = toMusicXml(buildNotation(notes, measures, PPQ, { key }), { title: 'Rund', bpm: 100, key });
    const song = load(xml);
    expect(song.title).toBe('Rund');
    expect(song.tempos[0]?.bpm).toBeCloseTo(100, 0);
    expect(song.timeSignatures[0]).toMatchObject({ numerator: 3, denominator: 4 });
    expect(song.keySignatures[0]).toMatchObject({ key: 'A', scale: 'minor' });
    const pick = (hand: Hand) =>
      song.notes
        .filter((x) => x.hand === hand)
        .map((x) => [x.midi, x.startTick, x.durationTicks])
        .sort((a, b) => a[1]! - b[1]! || a[0]! - b[0]!);
    const expected = (hand: Hand) =>
      notes
        .filter((x) => x.hand === hand)
        .map((x) => [x.midi, x.startTick, x.durationTicks])
        .sort((a, b) => a[1]! - b[1]! || a[0]! - b[0]!);
    expect(pick('right')).toEqual(expected('right'));
    expect(pick('left')).toEqual(expected('left'));
  });
});

/** Kleiner ZIP-Schreiber nur für den Test (CRC wird vom Leser nicht geprüft). */
async function makeZip(files: { name: string; data: Uint8Array; deflate: boolean }[]): Promise<Uint8Array> {
  const out: number[] = [];
  const central: number[] = [];
  const u16 = (n: number) => [n & 0xff, (n >> 8) & 0xff];
  const u32 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff];
  for (const f of files) {
    const name = [...new TextEncoder().encode(f.name)];
    const data = f.deflate
      ? new Uint8Array(
          await new Response(
            new ReadableStream<Uint8Array<ArrayBuffer>>({
              start(c) {
                c.enqueue(f.data.slice());
                c.close();
              },
            }).pipeThrough(new CompressionStream('deflate-raw')),
          ).arrayBuffer(),
        )
      : f.data;
    const method = f.deflate ? 8 : 0;
    const offset = out.length;
    const common = [
      ...u16(20),
      ...u16(0),
      ...u16(method),
      ...u16(0),
      ...u16(0),
      ...u32(0),
      ...u32(data.length),
      ...u32(f.data.length),
      ...u16(name.length),
      ...u16(0),
    ];
    out.push(...u32(0x04034b50), ...common, ...name, ...data);
    central.push(
      ...u32(0x02014b50),
      ...u16(20),
      ...common,
      ...u16(0),
      ...u16(0),
      ...u16(0),
      ...u32(0),
      ...u32(offset),
      ...name,
    );
  }
  const cdOffset = out.length;
  out.push(...central);
  out.push(
    ...u32(0x06054b50),
    ...u16(0),
    ...u16(0),
    ...u16(files.length),
    ...u16(files.length),
    ...u32(central.length),
    ...u32(cdOffset),
    ...u16(0),
  );
  return new Uint8Array(out);
}
