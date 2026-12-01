/**
 * Harmony Assist: verbindet Input, Tonart-Tracker, Akkorderkennung und Vorschläge mit der UI.
 * Ghost-Notes und Skalentöne liegen in `harmonyLive`, damit die Klaviatur sie pro Frame lesen kann.
 */
import { detectChord, respell, type DetectedChord } from '../core/chord-detection/chord';
import { analyzeSongChords, harmonicWindows, songHistogram } from '../core/chord-detection/song-chords';
import {
  chordFromScale,
  romanFor,
  scalePcs,
  suggestNext,
  voiceChord,
  type ChordSuggestion,
  type Voicing,
} from '../core/harmony-suggestions/harmony';
import { CLASS_QUALITY, CLASS_SUFFIX } from '../core/harmony-suggestions/degrees';
import {
  advanceBlues,
  bluesDegree,
  dominantRoots,
  lightShapeFor,
  STYLES,
  type Style,
} from '../core/harmony-suggestions/styles';
import { surpriseChord } from '../core/harmony-suggestions/surprise';
import { SuggestionMemory } from '../core/harmony-suggestions/variation';
import { parseKey, pc, sameKey, speller, type MusicalKey } from '../core/key-detection/key';
import { estimateKey, KeyTracker } from '../core/key-detection/krumhansl';
import { NoteTrail } from '../core/free-play/note-trail';
import type { Song } from '../core/note-event-model/types';
import { audio, hub, live } from './runtime';
import { useApp } from './store/app-store';
import { useHarmony, type KeySource, type SuggestionChip } from './store/harmony-store';
import { useSettings } from './store/settings';

/** Markierungen des Lernmodus: Skalentöne und hervorgehobene Tasten */
export interface TheoryMarks {
  scalePcs?: readonly number[] | undefined;
  ghost?: readonly number[] | undefined;
}

export const harmonyLive = {
  /** Lernmodus „Musiktheorie“: ersetzt die übrigen Markierungen, solange er offen ist */
  theory: {} as TheoryMarks,
  /** Vom Nutzer gewählter Vorschlag (Hover/Anpinnen) */
  ghost: null as Voicing | null,
  /** Automatisch angezeigter wahrscheinlichster Folgeakkord (dezenter dargestellt) */
  autoGhost: null as Voicing | null,
  scalePcs: null as ReadonlySet<number> | null,
};

/** Verlauf des freien Spiels (aufsteigende Noten + Akkordmarken) */
export const freeTrail = new NoteTrail(20_000);

const tracker = new KeyTracker(8000);
let estimated: { key: MusicalKey; confidence: number } | null = null;
/** Rechte-Hand-Töne des zuletzt gespielten Akkords – Referenz für stimmführungsnahe Voicings */
let lastUpper: number[] = [];

function effectiveKey(): { key: MusicalKey | null; source: KeySource; confidence: number } {
  const s = useSettings.getState();
  if (s.harmonyKey) return { key: s.harmonyKey, source: 'manual', confidence: 1 };
  if (estimated) return { key: estimated.key, source: 'auto', confidence: estimated.confidence };
  const songKey = useHarmony.getState().songKey;
  if (songKey) return { key: songKey, source: 'song', confidence: 1 };
  return { key: null, source: 'none', confidence: 0 };
}

function toChips(list: ChordSuggestion[]): SuggestionChip[] {
  const style = currentStyle();
  const pref = useSettings.getState().harmonyVoicing;
  return list.map((c) => {
    const light = lightShapeFor(style, c.cls, pref);
    const v = voiceChord(c.rootPc, c.pcs, lastUpper, { light });
    return { ...c, bass: v.bass, upper: v.upper, light };
  });
}

/** Gedächtnis der letzten Würfe: was gespielt und vorgeschlagen wurde */
const memory = new SuggestionMemory(12);
/** Aktueller Wurf. Neu gewürfelt wird nur bei einem neu gespielten Akkord oder geänderten Vorgaben. */
let roll: { sig: string; chips: SuggestionChip[] } = { sig: '', chips: [] };
/** Position im 12-Takt-Schema: der Takt, dessen Akkord als Nächstes erwartet wird */
let bluesBar = 0;

function currentStyle(): Style {
  return STYLES[useSettings.getState().harmonyStyle] ?? STYLES.pop;
}

function bluesGuideActive(): boolean {
  const s = useSettings.getState();
  return s.harmonyStyle === 'blues' && s.harmonyBlues12;
}

/** 12-Takt-Schema von vorn beginnen. */
export function resetBlues(): void {
  bluesBar = 0;
  useHarmony.getState().set({ bluesBar });
  roll = { ...roll, sig: '' };
  recompute();
}

const NO_CHIPS: SuggestionChip[] = [];
let rollMs = -Infinity;
/** Nacheinander gegriffene Töne (C → Cmaj7) innerhalb dieser Zeit sind ein Akkord, also ein Wurf */
const SAME_CHORD_MS = 250;

/** Vorschläge zum Akkord: bei neuem Akkord oder geänderten Vorgaben würfeln, sonst die vorhandenen. */
function suggestionsFor(chord: DetectedChord | null, key: MusicalKey, newChord: boolean): SuggestionChip[] {
  const { harmonyVariety, harmonyVoicing } = useSettings.getState();
  const style = currentStyle();
  const guide = bluesGuideActive();
  const sig = [key.tonicPc, key.mode, harmonyVariety, style.id, guide, harmonyVoicing].join('|');
  if (!newChord && sig === roll.sig) return roll.chips;
  const now = performance.now();
  // Geänderte Vorgaben oder ein noch wachsender Akkord ersetzen den letzten Wurf
  const growing = newChord && now - rollMs < SAME_CHORD_MS;
  if (!newChord || growing) memory.pop();
  let list = suggestNext(chord, key, 6, { variety: harmonyVariety, memory, style });
  if (guide) {
    // Der Akkord des nächsten Takts steht immer vorn, auch wenn er sich wiederholt
    if (newChord && !growing && chord) bluesBar = advanceBlues(bluesBar, chord.rootPc, key);
    const next = { ...chordFromScale(bluesDegree(bluesBar, key.mode), key), probability: 1 };
    list = [next, ...list.filter((c) => c.numeral !== next.numeral)].slice(0, 6);
    useHarmony.getState().set({ bluesBar });
  }
  const numeral = chord ? romanFor(chord, key, style)?.numeral : undefined;
  memory.push(chord && numeral ? { numeral, rootPc: chord.rootPc } : null, list);
  roll = { sig, chips: toChips(list) };
  if (newChord) rollMs = now;
  return roll.chips;
}

/** „Überrasche mich“: hängt einen leiterfremden Akkord an die Vorschläge an und zeigt ihn. */
export function surprise(): void {
  const { key, chord } = useHarmony.getState();
  if (!key) return;
  const base = roll.chips.filter((c) => !c.reason);
  const prev = roll.chips.find((c) => c.reason);
  const pick = surpriseChord(chord, key, {
    memory,
    exclude: [...base.map((c) => c.symbol), ...(prev ? [prev.symbol] : [])],
  });
  if (!pick) return;
  const chip = { ...toChips([pick])[0]!, reason: pick.reason };
  roll = { ...roll, chips: [...base, chip] };
  useHarmony.getState().set({ suggestions: roll.chips, pinned: null });
  togglePin(chip, 'surprise');
}

/** Zwei Töne gelten als gemeinsam angeschlagen, wenn sie höchstens so weit auseinanderliegen … */
const DYAD_MS = 90;
/** … und so lange kein dritter dazukommt (sonst würde jeder Akkord kurz als Quinte erkannt). */
const noteOnMs = new Map<number, number>();
let dyadTimer: ReturnType<typeof setTimeout> | null = null;

/** 'struck' = gemeinsam angeschlagen, 'pending' = vielleicht kommt noch ein Ton, 'loose' = nacheinander gespielt */
function dyadState(sounding: readonly number[]): 'struck' | 'pending' | 'loose' {
  const times = sounding.map((m) => (hub.pressed.has(m) ? (noteOnMs.get(m) ?? -Infinity) : -Infinity));
  const last = Math.max(...times);
  if (last - Math.min(...times) > DYAD_MS || last === -Infinity) return 'loose';
  const wait = last + DYAD_MS - performance.now();
  if (wait <= 0) return 'struck';
  if (dyadTimer !== null) clearTimeout(dyadTimer);
  dyadTimer = setTimeout(() => {
    dyadTimer = null;
    recompute(true);
  }, wait + 1);
  return 'pending';
}

/** Deutung der zuletzt gegriffenen zwei Töne; bleibt bestehen, auch wenn die Vorschläge danach wechseln */
let lastDyad: { id: string; chord: DetectedChord | null } | null = null;

function dyadFor(
  sounding: readonly number[],
  spell: (pc: number) => string,
  key: MusicalKey | null,
): DetectedChord | null {
  const id = [...sounding]
    .sort((a, b) => a - b)
    .map((m) => `${m}@${noteOnMs.get(m) ?? 0}`)
    .join();
  if (lastDyad?.id === id) return lastDyad.chord && respell(lastDyad.chord, spell);
  const expected = roll.chips
    .filter((c) => c.light === 'guide' || c.light === 'root3')
    .map((c) => ({
      rootPc: c.rootPc,
      quality: CLASS_QUALITY[c.cls],
      suffix: CLASS_SUFFIX[c.cls],
      typeName: CLASS_QUALITY[c.cls],
      pcs: c.pcs,
      low: c.bass,
      high: c.upper[0] ?? c.bass,
    }));
  const chord = detectChord(sounding, spell, {
    expected,
    dominantRoots: key ? dominantRoots(currentStyle(), key) : [],
  });
  lastDyad = { id, chord };
  return chord;
}

/**
 * Akkord, Stufe und Vorschläge neu berechnen.
 * Ein neuer Akkord wird nur nach einem Anschlag übernommen – beim Loslassen werden die Tasten nacheinander frei,
 * und die Zwischenstufen (z. B. D-F-A nach Bm7♭5) sollen nicht als „gespielter Akkord“ gelten.
 */
function recompute(afterNoteOn = false): void {
  const { key, source, confidence } = effectiveKey();
  const spell = speller(key);
  const sounding = [...new Set([...hub.pressed.keys(), ...hub.sustained])];
  const dyad = new Set(sounding.map(pc)).size === 2 ? dyadState(sounding) : null;
  const now =
    dyad === null ? detectChord(sounding, spell) : dyad === 'struck' ? dyadFor(sounding, spell, key) : null;
  const dyadAmbiguous = dyad === 'struck' && now === null;
  const h = useHarmony.getState();
  let chord = h.chord;
  let newChord = false;
  if (now && (afterNoteOn || !chord)) {
    if (afterNoteOn && (now.symbol !== h.chord?.symbol || !h.chordSounding))
      freeTrail.mark(now.symbol, performance.now());
    newChord = now.symbol !== h.chord?.symbol || !h.chordSounding;
    chord = now;
    const bass = Math.min(...sounding);
    // Zwei Töne sind beide „Oberstimme“: auch ein reduziertes Voicing führt die Stimmen weiter
    lastUpper = sounding.filter((m) => now.dyad || (m !== bass && m >= 55)).sort((a, b) => a - b);
  } else if (chord) {
    // Schreibweise an die (evtl. neue) Tonart anpassen
    chord = respell(chord, spell);
  }
  const numeral = chord && key ? (romanFor(chord, key, currentStyle())?.numeral ?? null) : null;
  const suggestions = key ? suggestionsFor(chord, key, newChord) : NO_CHIPS;

  const isSounding = now !== null && now.symbol === chord?.symbol;
  const chordChanged = chord?.symbol !== h.chord?.symbol || isSounding !== h.chordSounding;
  const keyChanged =
    !sameKey(key, h.key) || source !== h.keySource || Math.abs(confidence - h.keyConfidence) > 0.05;
  const sugChanged = suggestions !== h.suggestions;
  // Neuer Akkord: ein angepinnter Vorschlag des vorigen Wurfs gilt nicht mehr
  if (newChord && h.pinned && /^(bar-|free-|surprise)/.test(h.pinned)) togglePin(null, null);
  if (
    dyadAmbiguous !== h.dyadAmbiguous ||
    chordChanged ||
    keyChanged ||
    sugChanged ||
    numeral !== h.chordNumeral
  ) {
    useHarmony.getState().set({
      chord,
      chordSounding: isSounding,
      dyadAmbiguous,
      chordNumeral: numeral,
      key,
      keySource: source,
      keyConfidence: confidence,
      suggestions,
    });
  }
  updateScaleTones();
  updateAutoGhost(chord !== null ? suggestions[0] : undefined);
}

/** Nur im freien Spiel ohne Stück – bei pausiertem Übungsstück würde er sich mit den erwarteten Tasten überlagern. */
function updateAutoGhost(top: SuggestionChip | undefined): void {
  const s = useSettings.getState();
  harmonyLive.autoGhost =
    s.harmonyFree && s.harmonyAutoGhost && top && !useApp.getState().song
      ? { bass: top.bass, upper: top.upper }
      : null;
}

function updateScaleTones(): void {
  const s = useSettings.getState();
  const key = useHarmony.getState().key;
  harmonyLive.scalePcs = s.harmonyScaleTones && key ? new Set(scalePcs(key)) : null;
}

/** Tonart und Akkordfolge eines Stücks bestimmen. */
function analyzeSong(song: Song | null): void {
  if (!song) {
    useHarmony.getState().set({ songKey: null, segments: [] });
    return;
  }
  const ks = song.keySignatures[0];
  const songKey = (ks && parseKey(ks.key, ks.scale)) ?? estimateKey(songHistogram(live.notes))?.key ?? null;
  const windows = harmonicWindows(live.measures, live.beats, song.durationSec);
  const segments = analyzeSongChords(live.notes, windows, speller(songKey));
  useHarmony.getState().set({ songKey, segments });
}

export function showGhost(v: Voicing | null): void {
  harmonyLive.ghost = v;
}

/** Vorschlag anpinnen (bzw. lösen) und optional anspielen. */
export function togglePin(chip: SuggestionChip | null, id: string | null): void {
  const h = useHarmony.getState();
  if (!chip || h.pinned === id) {
    h.set({ pinned: null });
    harmonyLive.ghost = null;
    return;
  }
  h.set({ pinned: id });
  harmonyLive.ghost = { bass: chip.bass, upper: chip.upper };
  if (useSettings.getState().harmonyAudition) {
    for (const m of [chip.bass, ...chip.upper]) audio.playNote('app', m, 0.55, 0, 1.2);
  }
}

export function startHarmony(): () => void {
  let pending = false;
  let sawNoteOn = false;
  const schedule = (noteOn = false) => {
    sawNoteOn ||= noteOn;
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      const on = sawNoteOn;
      sawNoteOn = false;
      recompute(on);
    });
  };

  const offInput = hub.subscribe((e) => {
    // Antworten im Lernmodus sind kein freies Spiel
    if (useApp.getState().theoryOpen && e.type === 'noteon') return;
    if (e.type === 'noteon') {
      noteOnMs.set(e.midi, performance.now());
      tracker.noteOn(e.midi, e.timeMs, e.velocity);
      freeTrail.noteOn(e.midi, performance.now(), e.velocity);
      // Erster Anschlag ohne Stück → Bibliotheks-Startansicht ausblenden
      if (!useApp.getState().song && !useApp.getState().freePlay) useApp.getState().set({ freePlay: true });
    } else if (e.type === 'noteoff') {
      tracker.noteOff(e.midi, e.timeMs);
      freeTrail.noteOff(e.midi, performance.now());
    }
    schedule(e.type === 'noteon');
  });

  const keyTimer = setInterval(() => {
    freeTrail.prune(performance.now());
    const est = tracker.estimate(performance.now());
    const next = est ? { key: est.key, confidence: est.confidence } : null;
    if (
      !sameKey(next?.key ?? null, estimated?.key ?? null) ||
      Math.abs((next?.confidence ?? 0) - (estimated?.confidence ?? 0)) > 0.05
    ) {
      estimated = next;
      schedule();
    }
  }, 1000);

  const offSettings = useSettings.subscribe((s, prev) => {
    if (
      s.harmonyKey !== prev.harmonyKey ||
      s.harmonyScaleTones !== prev.harmonyScaleTones ||
      s.harmonyAutoGhost !== prev.harmonyAutoGhost ||
      s.harmonyStyle !== prev.harmonyStyle ||
      s.harmonyBlues12 !== prev.harmonyBlues12 ||
      s.harmonyVoicing !== prev.harmonyVoicing ||
      s.harmonyVariety !== prev.harmonyVariety ||
      s.harmonyFree !== prev.harmonyFree
    ) {
      schedule();
    }
  });

  const offSong = useApp.subscribe((a, prev) => {
    if (a.song !== prev.song) {
      analyzeSong(a.song);
      schedule();
    }
    if (a.theoryOpen !== prev.theoryOpen) schedule();
    // Start/Pause ändert, ob der automatische Vorschlag sichtbar ist
    if (a.transport !== prev.transport) schedule();
  });
  analyzeSong(useApp.getState().song);
  recompute();

  return () => {
    offInput();
    if (dyadTimer !== null) clearTimeout(dyadTimer);
    clearInterval(keyTimer);
    offSettings();
    offSong();
  };
}

/** Tonart-Schätzung zurücksetzen (z. B. beim Wechsel zu einem neuen Stück im Freispiel). */
export function resetKeyTracker(): void {
  tracker.reset();
  estimated = null;
  memory.clear();
  bluesBar = 0;
  recompute();
}
