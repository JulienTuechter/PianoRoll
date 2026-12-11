// @vitest-environment jsdom
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../core/audio-engine/tone-engine', () => {
  class FakeAudio {
    played: number[] = [];
    resume() {
      return Promise.resolve();
    }
    playNote(_bus: string, midi: number) {
      this.played.push(midi);
    }
    noteOn() {}
    noteOff() {}
    click() {}
    setSustain() {}
    allNotesOff() {}
    setVolume() {}
    setMuted() {}
  }
  return { ToneAudioEngine: FakeAudio };
});
vi.mock('./library-repo', async () => {
  const { MemoryLibraryRepository } = await import('../core/library/memory-repository');
  return { libraryRepo: new MemoryLibraryRepository() };
});

const { hub, audio } = await import('./runtime');
const svc = await import('./harmony-service');
const { useHarmony } = await import('./store/harmony-store');
const { useApp } = await import('./store/app-store');
const { defaultSettings, migrateSettings, settingsHydrated, useSettings } = await import('./store/settings');

let stop: () => void;

beforeAll(async () => {
  await settingsHydrated();
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'performance',
      'requestAnimationFrame',
    ],
  });
  stop = svc.startHarmony();
});
afterAll(() => {
  stop();
  vi.useRealTimers();
});

const on = (...midis: number[]) => {
  for (const midi of midis)
    hub.emit({ type: 'noteon', midi, velocity: 0.7, timeMs: performance.now(), source: 'midi' });
  vi.advanceTimersByTime(20);
};
const off = () => {
  hub.releaseSource('midi', performance.now());
  vi.advanceTimersByTime(20);
};
const strike = (...midis: number[]) => {
  off();
  vi.advanceTimersByTime(400);
  on(...midis);
  vi.advanceTimersByTime(150);
};
const state = () => useHarmony.getState();

beforeEach(() => {
  off();
  useSettings.getState().update({
    ...defaultSettings,
    harmonyKey: { tonicPc: 0, mode: 'major' },
    harmonyStyle: 'classical',
    harmonyVariety: 1,
  });
  useApp.getState().set({ song: null });
  state().set({ chord: null, chordSounding: false, pinned: null, dyadAmbiguous: false });
  vi.advanceTimersByTime(500);
});

describe('Vorschläge im freien Spiel', () => {
  it('würfelt pro neu gespieltem Akkord einmal, nicht bei jedem Tastendruck', () => {
    strike(60, 64, 67);
    const first = state().suggestions;
    expect(first.length).toBeGreaterThanOrEqual(4);
    on(72); // Oktave dazu: derselbe Akkord
    expect(state().suggestions).toBe(first);
    hub.emit({ type: 'noteoff', midi: 64, timeMs: performance.now(), source: 'midi' });
    vi.advanceTimersByTime(20);
    expect(state().suggestions).toBe(first);
    strike(53, 57, 60);
    expect(state().suggestions).not.toBe(first);
  });

  it('wechselt den Stil und schreibt ihn in die Chips', () => {
    strike(60, 64, 67);
    useSettings.getState().update({ harmonyStyle: 'jazz' });
    vi.advanceTimersByTime(20);
    expect(state().chordNumeral).toBe('Imaj7');
    expect(state().suggestions.every((c) => /7|9|13/.test(c.symbol))).toBe(true);
  });

  it('hängt mit „Überrasche mich“ einen leiterfremden Akkord an und spielt ihn an', () => {
    strike(60, 64, 67);
    const before = state().suggestions.length;
    (audio as unknown as { played: number[] }).played.length = 0;
    svc.surprise();
    const s = state().suggestions;
    expect(s).toHaveLength(before + 1);
    expect(s[s.length - 1]!.reason).toBeDefined();
    expect(state().pinned).toBe('surprise');
    expect((audio as unknown as { played: number[] }).played).toEqual([
      s[s.length - 1]!.bass,
      ...s[s.length - 1]!.upper,
    ]);
    svc.surprise();
    expect(state().suggestions).toHaveLength(before + 1);
    strike(53, 57, 60);
    expect(state().suggestions.some((c) => c.reason)).toBe(false);
    expect(state().pinned).toBeNull();
  });

  it('führt durch das 12-Takt-Schema', () => {
    useSettings.getState().update({ harmonyStyle: 'blues', harmonyBlues12: true });
    svc.resetBlues();
    expect(state().suggestions[0]!.numeral).toBe('I7');
    for (let i = 0; i < 4; i++) strike(48, 64, 67, 70);
    expect(state().bluesBar).toBe(4);
    expect(state().suggestions[0]!.numeral).toBe('IV7');
    strike(43, 59, 62, 65);
    expect(state().bluesBar).toBe(4);
  });
});

describe('zwei Töne im freien Spiel', () => {
  it('erkennt eine Quinte erst, wenn kein dritter Ton folgt', () => {
    on(48, 55);
    expect(state().chord).toBeNull();
    vi.advanceTimersByTime(150);
    expect(state().chord?.symbol).toBe('C5');
    off();
    state().set({ chord: null });
    vi.advanceTimersByTime(300);
    on(48, 55);
    vi.advanceTimersByTime(30);
    on(64);
    vi.advanceTimersByTime(150);
    expect(state().chord?.symbol).toBe('C');
  });

  it('hält nacheinander gespielte Töne nicht für einen Akkord', () => {
    on(48);
    vi.advanceTimersByTime(300);
    on(55);
    vi.advanceTimersByTime(300);
    expect(state().chord).toBeNull();
    expect(state().dyadAmbiguous).toBe(false);
  });

  it('weist bei einer Terz nur auf die Mehrdeutigkeit hin', () => {
    strike(60, 64);
    expect(state().chord).toBeNull();
    expect(state().dyadAmbiguous).toBe(true);
    off();
    expect(state().dyadAmbiguous).toBe(false);
  });

  it('Jazz: vorgeschlagene Leittöne lassen sich spielen, Ghost und Anspielen haben zwei Töne', () => {
    useSettings.getState().update({ harmonyStyle: 'jazz', harmonyVariety: 0 });
    strike(48, 64, 67, 71); // Cmaj7
    const dm = state().suggestions.find((c) => c.numeral === 'ii7')!;
    expect(dm.upper).toHaveLength(1);
    expect(svc.harmonyLive.autoGhost?.upper).toHaveLength(1);
    (audio as unknown as { played: number[] }).played.length = 0;
    svc.togglePin(dm, 'bar-ii7');
    expect((audio as unknown as { played: number[] }).played).toHaveLength(2);
    strike(dm.bass, ...dm.upper);
    expect(state().chord?.symbol).toBe('Dm7');
    expect(state().chord?.dyad?.assumed).toBe(true);
    // Neue Vorschläge ändern die Deutung der noch klingenden Töne nicht
    expect(state().chordSounding).toBe(true);
    expect(state().suggestions[0]!.numeral).toBe('V7');
  });

  it('Voicing „Voll“ und „Reduziert“ überschreiben den Stil', () => {
    useSettings.getState().update({ harmonyStyle: 'jazz', harmonyVoicing: 'full' });
    strike(48, 64, 67, 71);
    expect(state().suggestions.every((c) => c.upper.length >= 3)).toBe(true);
    useSettings.getState().update({ harmonyStyle: 'classical', harmonyVoicing: 'light' });
    vi.advanceTimersByTime(20);
    expect(state().suggestions.every((c) => c.upper.length === 1)).toBe(true);
  });
});

describe('Migration der Einstellungen', () => {
  it('ergänzt neue Felder, behält alte und entfernt „strict“', () => {
    const m = migrateSettings({ latencyMs: 33, strict: true });
    expect(m).toMatchObject({
      latencyMs: 33,
      harmonyStyle: 'pop',
      harmonyVariety: 0.4,
      harmonyVoicing: 'auto',
      harmonyBlues12: false,
    });
    expect('strict' in m).toBe(false);
  });
  it('ersetzt ungültige Werte', () => {
    const m = migrateSettings({ harmonyStyle: 'polka', harmonyVariety: 7, harmonyVoicing: 'x' });
    expect(m).toMatchObject({ harmonyStyle: 'pop', harmonyVariety: 1, harmonyVoicing: 'auto' });
    expect(migrateSettings({ harmonyVariety: null }).harmonyVariety).toBe(0.4);
  });
  it('v12: Effekt-Einstellungen mit Standardwerten, ungültige ersetzt bzw. begrenzt', () => {
    expect(migrateSettings({})).toMatchObject({
      fxScheme: 'notes',
      fxIntensity: 1,
      fxSmoke: true,
      fxShockwave: true,
      fxShake: false,
    });
    expect(migrateSettings({ fxScheme: 'disco', fxIntensity: 9 })).toMatchObject({
      fxScheme: 'notes',
      fxIntensity: 1.5,
    });
    expect(migrateSettings({ fxScheme: 'fire', fxIntensity: 0 })).toMatchObject({
      fxScheme: 'fire',
      fxIntensity: 0.25,
    });
    expect(migrateSettings({ fxIntensity: 'viel' }).fxIntensity).toBe(1);
  });
});
