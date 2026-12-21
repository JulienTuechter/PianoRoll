import { writeMidi, type MidiExportNote, type MidiExportTrack } from '../export/midi-writer';
import type { MusicalKey } from '../key-detection/key';
import { isZip, readZip } from './unzip';

/**
 * Import von MusicXML (.musicxml/.xml und komprimiert .mxl). Die Partitur wird in eine Standard-MIDI-Datei
 * umgerechnet: Bibliothek, Datensicherung, Export und Notenansicht arbeiten so weiter nur mit MIDI-Bytes.
 *
 * Unterstützt: score-partwise und score-timewise, Akkorde, Stimmen (backup/forward), Haltebögen,
 * Transposition, Tempo (sound/metronome), Taktart- und Tonartwechsel, Auftakte, Dynamik,
 * Haltepedal, Wiederholungen mit Volten sowie Sprünge (D.C., D.S., Coda, Fine).
 */

const PPQ = 480;
const DEFAULT_BPM = 120;
const DEFAULT_VELOCITY = 0.7;
const STEP_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const DYNAMICS: Record<string, number> = {
  pppppp: 0.12,
  ppppp: 0.16,
  pppp: 0.22,
  ppp: 0.3,
  pp: 0.38,
  p: 0.48,
  mp: 0.58,
  mf: 0.68,
  f: 0.8,
  ff: 0.9,
  fff: 0.97,
  ffff: 1,
  fffff: 1,
  ffffff: 1,
};
/** Notenwert der Metronomangabe in Vierteln */
const BEAT_UNIT: Record<string, number> = {
  long: 16,
  breve: 8,
  whole: 4,
  half: 2,
  quarter: 1,
  eighth: 0.5,
  '16th': 0.25,
  '32nd': 0.125,
};

export class MusicXmlError extends Error {
  override name = 'MusicXmlError';
  constructor(
    message: string,
    readonly detail: string,
  ) {
    super(message);
  }
}

export interface ScoreConversion {
  /** Standard-MIDI-Datei (Typ 1) */
  bytes: Uint8Array<ArrayBuffer>;
  /** Titel aus der Partitur (work-title / movement-title), falls vorhanden */
  title: string | null;
}

export type ScoreFormat = 'midi' | 'musicxml';

const MIDI_EXT = /\.(mid|midi)$/i;
const MUSICXML_EXT = /\.(musicxml|mxl|xml)$/i;

/** Erkennt das Format am Inhalt, sonst an der Endung. */
export function detectScoreFormat(fileName: string, bytes: Uint8Array): ScoreFormat | null {
  if (bytes[0] === 0x4d && bytes[1] === 0x54 && bytes[2] === 0x68 && bytes[3] === 0x64) return 'midi'; // MThd
  if (isZip(bytes) && /\.mxl$/i.test(fileName)) return 'musicxml';
  const head = decodeText(bytes.subarray(0, 4096));
  if (/<score-(partwise|timewise)\b/.test(head)) return 'musicxml';
  if (MIDI_EXT.test(fileName)) return 'midi';
  if (MUSICXML_EXT.test(fileName)) return 'musicxml';
  return null;
}

export function isScoreFileName(name: string): boolean {
  return MIDI_EXT.test(name) || MUSICXML_EXT.test(name);
}

function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  return new TextDecoder('utf-8').decode(bytes);
}

/** Liest MusicXML- oder MXL-Bytes und liefert eine MIDI-Datei. */
export async function musicXmlToMidi(data: ArrayBuffer | Uint8Array): Promise<ScoreConversion> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (!isZip(bytes)) return convertMusicXml(decodeText(bytes));
  let files: Map<string, Uint8Array>;
  try {
    files = await readZip(bytes, (n) => /\.(xml|musicxml)$/i.test(n));
  } catch (err) {
    throw invalid(err instanceof Error ? err.message : String(err));
  }
  const container = files.get('META-INF/container.xml');
  let root: string | undefined;
  if (container) {
    const doc = parseXml(decodeText(container));
    root = doc.getElementsByTagName('rootfile')[0]?.getAttribute('full-path') ?? undefined;
  }
  root ??= [...files.keys()].find((n) => !n.startsWith('META-INF/'));
  const score = root ? files.get(root) : undefined;
  if (!score) throw invalid('keine Partitur im MXL-Archiv');
  return convertMusicXml(decodeText(score));
}

function invalid(detail: string): MusicXmlError {
  return new MusicXmlError(`Die Datei ist keine gültige MusicXML-Datei (${detail})`, detail);
}

function parseXml(xml: string): Document {
  if (typeof DOMParser === 'undefined') throw invalid('kein XML-Parser verfügbar');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const err = doc.getElementsByTagName('parsererror')[0];
  if (err) throw invalid(err.textContent?.trim().split('\n')[0] || 'XML-Fehler');
  return doc;
}

// ---------- kleine DOM-Helfer (nur direkte Kinder) ----------

function kids(el: Element, tag?: string): Element[] {
  const out: Element[] = [];
  for (let c = el.firstElementChild; c; c = c.nextElementSibling) if (!tag || c.tagName === tag) out.push(c);
  return out;
}
function kid(el: Element | undefined, tag: string): Element | undefined {
  if (!el) return undefined;
  for (let c = el.firstElementChild; c; c = c.nextElementSibling) if (c.tagName === tag) return c;
  return undefined;
}
function text(el: Element | undefined, tag: string): string | undefined {
  return kid(el, tag)?.textContent?.trim();
}
function num(el: Element | undefined, tag: string): number | undefined {
  const t = text(el, tag);
  if (t === undefined || t === '') return undefined;
  const v = Number(t);
  return Number.isFinite(v) ? v : undefined;
}
function numAttr(el: Element | undefined, name: string): number | undefined {
  const a = el?.getAttribute(name);
  if (a === null || a === undefined || a === '') return undefined;
  const v = Number(a);
  return Number.isFinite(v) ? v : undefined;
}

// ---------- Modell einer Stimme/Partie ----------

interface ParsedNote {
  /** relativ zum Taktanfang, in Ticks (PPQ) */
  tick: number;
  dur: number;
  midi: number;
  velocity: number;
  staff: number;
  tieStart: boolean;
  tieStop: boolean;
}

interface ParsedMeasure {
  /** tatsächliche Länge in Ticks (größte erreichte Position) */
  length: number;
  notes: ParsedNote[];
  tempos: { tick: number; bpm: number }[];
  pedals: { tick: number; down: boolean }[];
  time: { numerator: number; denominator: number };
  key: { fifths: number; minor: boolean };
  // Wiederholungen (nur aus der ersten Partie ausgewertet)
  forwardRepeat: boolean;
  backwardRepeat: number | null;
  ending: number[] | null;
  endingStops: boolean;
  // Sprungmarken: Ziele (segno/coda) und Sprünge am Taktende
  segno: string | null;
  coda: string | null;
  toCoda: string | null;
  daCapo: boolean;
  dalSegno: string | null;
  fine: boolean;
}

/** Was die Spielreihenfolge von einem Takt wissen muss; fehlende Sprungangaben gelten als „keine“. */
export interface MeasureFlow {
  forwardRepeat: boolean;
  backwardRepeat: number | null;
  ending: number[] | null;
  endingStops: boolean;
  segno?: string | null;
  coda?: string | null;
  toCoda?: string | null;
  daCapo?: boolean;
  dalSegno?: string | null;
  fine?: boolean;
}

const DA_CAPO = /\bD\.\s?C\.|\bda\s+capo\b/i;
const DAL_SEGNO = /\bD\.\s?S\.|\bdal\s+segno\b/i;
const TO_CODA = /^\s*(to|zur|vers\s+la|alla)\s+coda\b/i;
const FINE = /^\s*fine\.?\s*$/i;

interface ParsedPart {
  id: string;
  name: string;
  program: number | undefined;
  percussion: boolean;
  staves: number;
  measures: ParsedMeasure[];
}

interface PartState {
  divisions: number;
  transpose: number;
  velocity: number;
  staves: number;
  time: { numerator: number; denominator: number };
  key: { fifths: number; minor: boolean };
}

function endingNumbers(attr: string | null): number[] {
  return (attr ?? '')
    .split(/[\s,.]+/)
    .map((s) => Number.parseInt(s, 10))
    .filter((n) => Number.isFinite(n) && n > 0);
}

function parseMeasure(m: Element, st: PartState): ParsedMeasure {
  const out: ParsedMeasure = {
    length: 0,
    notes: [],
    tempos: [],
    pedals: [],
    time: st.time,
    key: st.key,
    forwardRepeat: false,
    backwardRepeat: null,
    ending: null,
    endingStops: false,
    segno: null,
    coda: null,
    toCoda: null,
    daCapo: false,
    dalSegno: null,
    fine: false,
  };
  let cursor = 0;
  let lastStart = 0;
  const ticks = (divs: number) => (divs * PPQ) / st.divisions;
  const advance = (to: number) => {
    cursor = Math.max(0, to);
    out.length = Math.max(out.length, cursor);
  };

  const sound = (s: Element | undefined, at: number) => {
    if (!s) return false;
    let tempoSet = false;
    const tempo = numAttr(s, 'tempo');
    if (tempo && tempo > 0) {
      out.tempos.push({ tick: at, bpm: tempo });
      tempoSet = true;
    }
    const dyn = numAttr(s, 'dynamics');
    if (dyn !== undefined) st.velocity = Math.max(0.05, Math.min(1, (dyn / 100) * (90 / 127)));
    const label = (name: string) => {
      const v = s.getAttribute(name);
      return v === null || v === 'no' ? null : v || 'yes';
    };
    out.segno ??= label('segno');
    out.coda ??= label('coda');
    out.toCoda ??= label('tocoda');
    out.dalSegno ??= label('dalsegno');
    if (label('dacapo')) out.daCapo = true;
    if (label('fine')) out.fine = true;
    const damper = s.getAttribute('damper-pedal');
    if (damper) {
      const n = Number(damper);
      out.pedals.push({ tick: at, down: damper === 'yes' || (Number.isFinite(n) && n >= 50) });
    }
    return tempoSet;
  };

  for (const el of kids(m)) {
    switch (el.tagName) {
      case 'attributes': {
        const d = num(el, 'divisions');
        if (d && d > 0) st.divisions = d;
        const staves = num(el, 'staves');
        if (staves) st.staves = staves;
        const time = kid(el, 'time');
        if (time && !kid(time, 'senza-misura')) {
          // zusammengesetzte Angaben wie "3+2" werden aufsummiert
          const beats = (text(time, 'beats') ?? '4').split('+').reduce((s, b) => s + (Number(b) || 0), 0);
          const beatType = num(time, 'beat-type') ?? 4;
          if (beats > 0 && beatType > 0) st.time = { numerator: beats, denominator: beatType };
        }
        const key = kid(el, 'key');
        const fifths = num(key, 'fifths');
        if (fifths !== undefined) st.key = { fifths, minor: text(key, 'mode') === 'minor' };
        const tr = kid(el, 'transpose');
        if (tr) st.transpose = (num(tr, 'chromatic') ?? 0) + 12 * (num(tr, 'octave-change') ?? 0);
        if (cursor === 0) {
          out.time = st.time;
          out.key = st.key;
        }
        break;
      }
      case 'backup':
        advance(cursor - ticks(num(el, 'duration') ?? 0));
        break;
      case 'forward':
        advance(cursor + ticks(num(el, 'duration') ?? 0));
        break;
      case 'sound':
        sound(el, cursor);
        break;
      case 'direction': {
        const at = cursor + ticks(num(el, 'offset') ?? 0);
        const snd = kid(el, 'sound');
        const tempoSet = sound(snd, at);
        // Sprünge nur als Text/Symbol notiert (ohne <sound>-Angabe)?
        const soundJumps = ['segno', 'coda', 'tocoda', 'dacapo', 'dalsegno', 'fine'].some((a) =>
          snd?.hasAttribute(a),
        );
        if (!soundJumps) {
          const words = kids(el, 'direction-type')
            .flatMap((dt) => kids(dt, 'words'))
            .map((w) => w.textContent ?? '')
            .join(' ');
          const symbol = (tag: string) => kids(el, 'direction-type').some((dt) => kid(dt, tag));
          if (DA_CAPO.test(words)) out.daCapo = true;
          else if (DAL_SEGNO.test(words)) out.dalSegno ??= 'yes';
          else if (TO_CODA.test(words)) out.toCoda ??= 'yes';
          else if (FINE.test(words)) out.fine = true;
          else if (symbol('coda')) out.coda ??= 'yes';
          if (symbol('segno')) out.segno ??= 'yes';
        }
        for (const dt of kids(el, 'direction-type')) {
          const metro = kid(dt, 'metronome');
          const perMinute = num(metro, 'per-minute');
          if (!tempoSet && metro && perMinute && perMinute > 0) {
            const unit = BEAT_UNIT[text(metro, 'beat-unit') ?? 'quarter'] ?? 1;
            const dots = kids(metro, 'beat-unit-dot').length;
            const quarters = unit * (2 - 0.5 ** dots);
            out.tempos.push({ tick: at, bpm: perMinute * quarters });
          }
          const dyn = kid(dt, 'dynamics');
          const mark = dyn?.firstElementChild?.tagName;
          if (mark && DYNAMICS[mark] !== undefined && !kid(el, 'sound')?.hasAttribute('dynamics'))
            st.velocity = DYNAMICS[mark];
          const pedal = kid(dt, 'pedal');
          if (pedal && !kid(el, 'sound')?.hasAttribute('damper-pedal')) {
            const type = pedal.getAttribute('type');
            if (type === 'start') out.pedals.push({ tick: at, down: true });
            else if (type === 'stop') out.pedals.push({ tick: at, down: false });
            else if (type === 'change') out.pedals.push({ tick: at, down: false }, { tick: at, down: true });
          }
        }
        break;
      }
      case 'note': {
        if (kid(el, 'grace')) break;
        const dur = ticks(num(el, 'duration') ?? 0);
        const isChord = !!kid(el, 'chord');
        const start = isChord ? lastStart : cursor;
        if (!isChord) {
          lastStart = cursor;
          advance(cursor + dur);
        }
        if (kid(el, 'cue') || kid(el, 'rest')) break;
        const pitch = kid(el, 'pitch');
        if (!pitch) break; // unpitched (Schlagzeug)
        const step = STEP_PC[text(pitch, 'step') ?? ''];
        const octave = num(pitch, 'octave');
        if (step === undefined || octave === undefined) break;
        const midi = (octave + 1) * 12 + step + Math.round(num(pitch, 'alter') ?? 0) + st.transpose;
        if (midi < 0 || midi > 127 || dur <= 0) break;
        let ties = kids(el, 'tie');
        if (ties.length === 0) ties = kids(kid(el, 'notations') ?? el, 'tied');
        const noteDyn = numAttr(el, 'dynamics');
        out.notes.push({
          tick: start,
          dur,
          midi,
          velocity:
            noteDyn !== undefined ? Math.max(0.05, Math.min(1, (noteDyn / 100) * (90 / 127))) : st.velocity,
          staff: Math.max(1, num(el, 'staff') ?? 1),
          tieStart: ties.some(
            (t) => t.getAttribute('type') === 'start' || t.getAttribute('type') === 'continue',
          ),
          tieStop: ties.some(
            (t) => t.getAttribute('type') === 'stop' || t.getAttribute('type') === 'continue',
          ),
        });
        break;
      }
      case 'barline': {
        const rep = kid(el, 'repeat');
        if (rep?.getAttribute('direction') === 'forward') out.forwardRepeat = true;
        if (rep?.getAttribute('direction') === 'backward')
          out.backwardRepeat = Math.max(2, numAttr(rep, 'times') ?? 2);
        const ending = kid(el, 'ending');
        const type = ending?.getAttribute('type');
        if (ending && type === 'start') out.ending = endingNumbers(ending.getAttribute('number'));
        if (ending && (type === 'stop' || type === 'discontinue')) out.endingStops = true;
        break;
      }
    }
  }
  return out;
}

/**
 * Spielreihenfolge der Takte mit ausgeführten Wiederholungen, Volten und Sprüngen.
 * Nach D.C./D.S. gelten wie üblich (und wie in MuseScore voreingestellt): keine Wiederholungen mehr,
 * bei Volten wird nur die letzte gespielt, „Fine“ beendet und „To Coda“ springt zur Coda.
 * Jeder D.C./D.S. wird nur einmal ausgeführt.
 */
export function playbackOrder(measures: readonly MeasureFlow[]): number[] {
  // Volten-Nummern gelten vom Start- bis zum Stopp-Takt
  const endings: (number[] | null)[] = [];
  let open: number[] | null = null;
  for (const m of measures) {
    if (m.ending) open = m.ending;
    endings.push(open);
    if (m.endingStops) open = null;
  }
  // Höchste Volta-Nummer je zusammenhängender Voltengruppe (wird nach einem Sprung gespielt)
  const groupMax: number[] = new Array<number>(measures.length).fill(0);
  for (let a = 0; a < measures.length;) {
    if (!endings[a]) {
      a++;
      continue;
    }
    let b = a;
    while (b < measures.length && endings[b]) b++;
    const max = Math.max(...endings.slice(a, b).flatMap((e) => e ?? []));
    groupMax.fill(max, a, b);
    a = b;
  }

  const find = (key: 'segno' | 'coda', label: string, from: number): number => {
    const hits = measures.map((m, i) => (m[key] ? i : -1)).filter((i) => i >= 0);
    const named = hits.find((i) => label !== 'yes' && measures[i]![key] === label);
    if (named !== undefined) return named;
    // Segno: der nächste davor; Coda: die nächste danach
    if (key === 'segno') return [...hits].reverse().find((i) => i <= from) ?? hits[0] ?? -1;
    return hits.find((i) => i > from) ?? hits[0] ?? -1;
  };

  const order: number[] = [];
  const usedJumps = new Set<number>();
  let afterJump = false;
  let repeatStart = 0;
  let pass = 1;
  let jumped = false;
  let i = 0;
  const limit = measures.length * 16;
  while (i < measures.length && order.length < limit) {
    const m = measures[i]!;
    if (m.forwardRepeat && !jumped) {
      repeatStart = i;
      pass = 1;
    }
    jumped = false;
    const ending = endings[i];
    if (ending && ending.length && !ending.includes(afterJump ? groupMax[i]! : pass)) {
      i++;
      continue;
    }
    // Nach der letzten Volta beginnt ein neuer Abschnitt
    if (!ending && pass > 1 && i > 0 && endings[i - 1]) {
      pass = 1;
      repeatStart = i;
    }
    order.push(i);
    if (m.backwardRepeat !== null && !afterJump) {
      if (pass < m.backwardRepeat) {
        pass++;
        i = repeatStart;
        jumped = true;
        continue;
      }
      pass = 1;
      repeatStart = i + 1;
    }
    if (afterJump && m.fine) break;
    if (afterJump && m.toCoda) {
      const target = find('coda', m.toCoda, i);
      if (target > i) {
        i = target;
        continue;
      }
    }
    if ((m.daCapo || m.dalSegno) && !usedJumps.has(i)) {
      const target = m.daCapo ? 0 : find('segno', m.dalSegno!, i);
      if (target >= 0) {
        usedJumps.add(i);
        afterJump = true;
        pass = 1;
        i = target;
        jumped = true;
        continue;
      }
    }
    i++;
  }
  return order;
}

function fifthsToKey(k: { fifths: number; minor: boolean }): MusicalKey {
  const major = (((k.fifths * 7) % 12) + 12) % 12;
  return k.minor ? { tonicPc: (major + 9) % 12, mode: 'minor' } : { tonicPc: major, mode: 'major' };
}

const PIANO_NAME = /piano|klavier|keyboard|cembalo|harpsichord|organ|orgel|^pf\.?$|^pno\.?$/i;

/** MusicXML-Text → MIDI-Datei */
export function convertMusicXml(xml: string): ScoreConversion {
  const doc = parseXml(xml);
  const root = doc.documentElement;
  const timewise = root.tagName === 'score-timewise';
  if (root.tagName !== 'score-partwise' && !timewise)
    throw invalid(`unbekanntes Wurzelelement <${root.tagName}>`);

  // Partien aus der part-list
  const info = new Map<string, { name: string; program?: number; percussion: boolean }>();
  for (const sp of doc.getElementsByTagName('score-part')) {
    const id = sp.getAttribute('id') ?? '';
    const inst = sp.getElementsByTagName('midi-instrument')[0];
    const program = num(inst, 'midi-program');
    info.set(id, {
      name: text(sp, 'part-name') || text(sp, 'part-abbreviation') || id,
      program: program !== undefined ? program - 1 : undefined, // MusicXML zählt ab 1
      percussion: num(inst, 'midi-channel') === 10,
    });
  }

  // Takt-Elemente je Partie
  const partMeasures = new Map<string, Element[]>();
  if (timewise) {
    for (const m of kids(root, 'measure'))
      for (const p of kids(m, 'part')) {
        const id = p.getAttribute('id') ?? '';
        if (!partMeasures.has(id)) partMeasures.set(id, []);
        partMeasures.get(id)!.push(p);
      }
  } else {
    for (const p of kids(root, 'part')) partMeasures.set(p.getAttribute('id') ?? '', kids(p, 'measure'));
  }
  if (partMeasures.size === 0) throw invalid('keine Partien gefunden');

  const parts: ParsedPart[] = [...partMeasures].map(([id, els]) => {
    const st: PartState = {
      divisions: 1,
      transpose: 0,
      velocity: DEFAULT_VELOCITY,
      staves: 1,
      time: { numerator: 4, denominator: 4 },
      key: { fifths: 0, minor: false },
    };
    const measures = els.map((m) => parseMeasure(m, st));
    const i = info.get(id);
    return {
      id,
      name: i?.name ?? id,
      program: i?.program,
      percussion: i?.percussion ?? false,
      staves: st.staves,
      measures,
    };
  });

  const first = parts[0]!;
  const measureCount = Math.max(...parts.map((p) => p.measures.length));
  const lengths = Array.from({ length: measureCount }, (_, i) => {
    const actual = Math.max(0, ...parts.map((p) => p.measures[i]?.length ?? 0));
    const ref = first.measures[i] ?? first.measures[first.measures.length - 1];
    const nominal = ref ? (PPQ * 4 * ref.time.numerator) / ref.time.denominator : PPQ * 4;
    return Math.round(actual > 0 ? actual : nominal);
  });
  const order = playbackOrder(first.measures);

  // Takte entlang der Spielreihenfolge auslegen
  const starts: number[] = [];
  let pos = 0;
  for (const i of order) {
    starts.push(pos);
    pos += lengths[i]!;
  }

  // Taktart (Abweichungen wie Auftakte als eigene Taktart, damit die Taktstriche stimmen), Tonart, Tempo
  const timeSigs: { tick: number; numerator: number; denominator: number }[] = [];
  const keys: { tick: number; key: MusicalKey }[] = [];
  order.forEach((i, k) => {
    const m = first.measures[i];
    if (!m) return;
    let { numerator, denominator } = m.time;
    const nominal = (PPQ * 4 * numerator) / denominator;
    if (lengths[i] !== nominal) {
      const unit = (PPQ * 4) / denominator;
      const n = lengths[i]! / unit;
      if (Number.isInteger(n) && n > 0) numerator = n;
      else if (Number.isInteger(lengths[i]! / (PPQ / 2))) {
        numerator = lengths[i]! / (PPQ / 2);
        denominator = 8;
      }
    }
    const lastSig = timeSigs[timeSigs.length - 1];
    if (!lastSig || lastSig.numerator !== numerator || lastSig.denominator !== denominator)
      timeSigs.push({ tick: starts[k]!, numerator, denominator });
    const key = fifthsToKey(m.key);
    const lastKey = keys[keys.length - 1]?.key;
    if (!lastKey || lastKey.tonicPc !== key.tonicPc || lastKey.mode !== key.mode)
      keys.push({ tick: starts[k]!, key });
  });

  const tempoMap = new Map<number, number>();
  for (const p of parts)
    order.forEach((i, k) => {
      for (const t of p.measures[i]?.tempos ?? []) {
        const tick = Math.round(starts[k]! + t.tick);
        if (!tempoMap.has(tick)) tempoMap.set(tick, t.bpm);
      }
    });
  const tempos = [...tempoMap].map(([tick, bpm]) => ({ tick, bpm })).sort((a, b) => a.tick - b.tick);
  const dedupTempos = tempos.filter((t, i) => i === 0 || t.bpm !== tempos[i - 1]!.bpm);

  // Spuren: Klavierpartien mit zwei Systemen → je Hand eine Spur
  const hasGrandStaff = parts.some((p) => p.staves >= 2);
  const tracks: MidiExportTrack[] = [];
  let channel = 0;
  for (const p of parts) {
    if (p.percussion) continue;
    const piano = p.staves >= 2 || PIANO_NAME.test(p.name);
    const program = p.program ?? (piano || !hasGrandStaff ? 0 : 48);
    const staffTracks = new Map<number, { notes: MidiExportNote[]; open: Map<number, MidiExportNote> }>();
    const trackFor = (staff: number) => {
      const s = p.staves >= 2 ? Math.min(staff, p.staves) : 1;
      if (!staffTracks.has(s)) staffTracks.set(s, { notes: [], open: new Map() });
      return staffTracks.get(s)!;
    };
    const pedal: { tick: number; down: boolean }[] = [];
    order.forEach((i, k) => {
      const m = p.measures[i];
      if (!m) return;
      const base = starts[k]!;
      for (const pd of m.pedals) pedal.push({ tick: Math.round(base + pd.tick), down: pd.down });
      const notes = [...m.notes].sort((a, b) => a.tick - b.tick);
      for (const n of notes) {
        const t = trackFor(n.staff);
        const startTick = Math.round(base + n.tick);
        const durationTicks = Math.max(1, Math.round(n.dur));
        const prev = n.tieStop ? t.open.get(n.midi) : undefined;
        if (prev && Math.abs(prev.startTick + prev.durationTicks - startTick) <= 2) {
          prev.durationTicks = startTick + durationTicks - prev.startTick;
          if (!n.tieStart) t.open.delete(n.midi);
          continue;
        }
        const note: MidiExportNote = { midi: n.midi, startTick, durationTicks, velocity: n.velocity };
        t.notes.push(note);
        if (n.tieStart) t.open.set(n.midi, note);
        else t.open.delete(n.midi);
      }
    });
    const ch = channel === 9 ? ++channel : channel;
    channel = Math.min(15, channel + 1);
    const staves = [...staffTracks.keys()].sort((a, b) => a - b);
    for (const s of staves) {
      const t = staffTracks.get(s)!;
      if (t.notes.length === 0) continue;
      const handName = p.staves >= 2 ? (s === 1 ? ' (RH)' : s === 2 ? ' (LH)' : ` (${s})`) : '';
      tracks.push({
        name: `${p.name}${handName}`,
        channel: ch,
        program,
        notes: t.notes,
        // Pedal nur einmal je Partie (auf der untersten Spur, wie bei Klavier-MIDIs üblich)
        ...(s === staves[staves.length - 1] && pedal.length ? { pedal } : {}),
      });
    }
  }

  const title =
    doc.getElementsByTagName('work-title')[0]?.textContent?.trim() ||
    doc.getElementsByTagName('movement-title')[0]?.textContent?.trim() ||
    null;
  const firstTempo = dedupTempos[0]?.tick === 0 ? dedupTempos[0].bpm : DEFAULT_BPM;
  const sig0 = timeSigs[0] ?? { tick: 0, numerator: 4, denominator: 4 };
  const bytes = writeMidi({
    ppq: PPQ,
    bpm: firstTempo,
    numerator: sig0.numerator,
    denominator: sig0.denominator,
    key: keys[0]?.key ?? null,
    title: title ?? '',
    tracks,
    tempoChanges: dedupTempos.filter((t) => t.tick > 0),
    timeSignatureChanges: timeSigs.slice(1),
    keyChanges: keys.slice(1),
  });
  return { bytes, title };
}
