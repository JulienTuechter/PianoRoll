import { useEffect, useRef, useState } from 'react';
import { midiToName } from '../../core/note-event-model/notes';
import { LOCALES, type LocalePref } from '../../i18n';
import { useT } from '../i18n';
import { useApp } from '../store/app-store';
import { DEFAULT_LEFT, DEFAULT_RIGHT, luminance } from '../theme';
import { defaultSettings, useSettings, type VisualQuality } from '../store/settings';
import { prefersReducedMotion } from '../scene/scene-model';
import { LATENCY_MAX_MS } from '../../core/latency/calibration';
import { BackupPanel } from './BackupPanel';
import { EffectSettings } from './EffectSettings';
import { LatencyCalibration } from './LatencyCalibration';
import { SuggestionSettings } from './SuggestionSettings';
import { MidiStatusPanel } from './MidiStatus';

/** Sprachnamen immer in der eigenen Sprache */
const LANGUAGE_NAMES: Record<(typeof LOCALES)[number], string> = { de: 'Deutsch', en: 'English' };

type SectionId =
  | 'language'
  | 'midi'
  | 'simulator'
  | 'sound'
  | 'visual'
  | 'effects'
  | 'colors'
  | 'notation'
  | 'scoring'
  | 'suggestions'
  | 'songs'
  | 'backup';

const QUALITIES: VisualQuality[] = ['low', 'medium', 'high'];
const QUALITY_LABEL = { low: 'qualityLow', medium: 'qualityMedium', high: 'qualityHigh' } as const;

export function SettingsDialog() {
  const t = useT();
  const reducedMotion = prefersReducedMotion();
  const open = useApp((s) => s.settingsOpen);
  const setApp = useApp((s) => s.set);
  const s = useSettings();
  const ref = useRef<HTMLDialogElement>(null);
  const paneRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<SectionId>('language');
  /** Nach einem Klick im Register bleibt die Wahl stehen, bis der Bildlauf zur Ruhe kommt */
  const jumpUntil = useRef(0);

  const sections: [SectionId, string][] = [
    ['language', t.settings.language],
    ['midi', t.settings.midiDevice],
    ['simulator', t.settings.simulator],
    ['sound', t.settings.sound],
    ['visual', t.settings.visual],
    ['effects', t.settings.effects],
    ['colors', t.settings.colors],
    ['notation', t.settings.notationHeading],
    ['scoring', t.settings.scoring],
    ['suggestions', t.settings.suggestions],
    ['songs', t.settings.songs],
    ['backup', t.backup.heading],
  ];

  /** Register: springt zum Abschnitt; der sichtbare Abschnitt wird markiert */
  /** `at`: Zeitstempel des Klicks (gleiche Uhr wie performance.now) */
  const jump = (id: SectionId, at: number) => {
    setActive(id);
    jumpUntil.current = at + 900;
    paneRef.current
      ?.querySelector<HTMLElement>(`[data-section="${id}"]`)
      ?.scrollIntoView({ block: 'start', behavior: reducedMotion ? 'auto' : 'smooth' });
  };

  useEffect(() => {
    const pane = paneRef.current;
    if (!open || !pane) return;
    // Markiert den letzten Abschnitt, dessen Anfang den oberen Rand erreicht hat (am Ende: den letzten)
    const onScroll = () => {
      if (performance.now() < jumpUntil.current) return;
      const all = [...pane.querySelectorAll<HTMLElement>('[data-section]')];
      const top = pane.getBoundingClientRect().top + 48;
      const atEnd = pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 2;
      let current = all[0];
      for (const el of all) if (el.getBoundingClientRect().top <= top) current = el;
      if (atEnd && pane.scrollTop > 0) current = all.at(-1);
      const id = current?.dataset.section as SectionId | undefined;
      if (id) setActive(id);
    };
    pane.addEventListener('scroll', onScroll, { passive: true });
    return () => pane.removeEventListener('scroll', onScroll);
  }, [open]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="dialog settings-dialog"
      aria-labelledby="settings-heading"
      onClose={() => setApp({ settingsOpen: false })}
    >
      <aside className="settings-rail">
        <h2 id="settings-heading">{t.settings.heading}</h2>
        <nav className="settings-index" aria-label={t.settings.sectionsNav}>
          {sections.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={active === id ? 'on' : ''}
              aria-current={active === id ? 'true' : undefined}
              onClick={(e) => jump(id, e.timeStamp)}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="dialog-actions settings-actions">
          <button
            className="btn"
            onClick={() =>
              s.update({
                ...defaultSettings,
                onboardingDone: true,
                midiDeviceId: s.midiDeviceId,
                locale: s.locale,
              })
            }
          >
            {t.settings.reset}
          </button>
          <button className="btn" onClick={() => s.update({ onboardingDone: false })}>
            {t.settings.showWizard}
          </button>
          <button className="btn primary" onClick={() => setApp({ settingsOpen: false })}>
            {t.common.close}
          </button>
        </div>
      </aside>

      <div className="settings-pane" ref={paneRef}>
        <fieldset id="set-language" data-section="language">
          <legend>{t.settings.language}</legend>
          <label className="field">
            <select
              value={s.locale}
              aria-label={t.settings.language}
              onChange={(e) => s.update({ locale: e.target.value as LocalePref })}
            >
              <option value="auto">{t.settings.languageAuto}</option>
              {LOCALES.map((l) => (
                <option key={l} value={l} lang={l}>
                  {LANGUAGE_NAMES[l]}
                </option>
              ))}
            </select>
          </label>
        </fieldset>
        <fieldset id="set-midi" data-section="midi">
          <legend>{t.settings.midiDevice}</legend>
          <MidiStatusPanel />
        </fieldset>
        <fieldset id="set-simulator" data-section="simulator">
          <legend>{t.settings.simulator}</legend>
          <label className="field">
            {t.settings.simVelocity(Math.round(s.simulatorVelocity * 127))}
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={s.simulatorVelocity}
              onChange={(e) => s.update({ simulatorVelocity: Number(e.target.value) })}
            />
          </label>
          <label className="field">
            {t.settings.keyLabels}
            <select
              value={s.keyboardLabels}
              onChange={(e) => s.update({ keyboardLabels: e.target.value as typeof s.keyboardLabels })}
            >
              <option value="de">{t.settings.keyLabelsDe}</option>
              <option value="en">{t.settings.keyLabelsEn}</option>
              <option value="off">{t.common.off}</option>
            </select>
          </label>
        </fieldset>
        <fieldset id="set-sound" data-section="sound">
          <legend>{t.settings.sound}</legend>
          <label className="check">
            <input type="checkbox" checked={s.echo} onChange={(e) => s.update({ echo: e.target.checked })} />
            {t.settings.echo}
          </label>
          <p className="help">{t.settings.echoHelp}</p>
          {s.echo && (
            <label className="field">
              {t.settings.echoVolume}
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={s.echoVolume}
                onChange={(e) => s.update({ echoVolume: Number(e.target.value) })}
              />
            </label>
          )}
          <label className="check">
            <input
              type="checkbox"
              checked={s.simulatorSound}
              onChange={(e) => s.update({ simulatorSound: e.target.checked })}
            />
            {t.settings.simulatorSound}
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={s.appSound}
              onChange={(e) => s.update({ appSound: e.target.checked })}
            />
            {t.settings.appSound}
          </label>
          <label className="field">
            {t.settings.appVolume}
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={s.appVolume}
              onChange={(e) => s.update({ appVolume: Number(e.target.value) })}
            />
          </label>
        </fieldset>
        <fieldset id="set-visual" data-section="visual">
          <legend>{t.settings.visual}</legend>
          <div className="field">
            {t.settings.colorMode}
            <div className="seg" role="group" aria-label={t.settings.colorMode}>
              <button
                className={s.noteColorMode === 'hand' ? 'on' : ''}
                aria-pressed={s.noteColorMode === 'hand'}
                onClick={() => s.update({ noteColorMode: 'hand' })}
              >
                {t.settings.colorByHand}
              </button>
              <button
                className={s.noteColorMode === 'pitch' ? 'on' : ''}
                aria-pressed={s.noteColorMode === 'pitch'}
                onClick={() => s.update({ noteColorMode: 'pitch' })}
                title={t.settings.colorByPitchTitle}
              >
                {t.settings.colorByPitch}
              </button>
            </div>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={s.beginnerMode}
              onChange={(e) => s.update({ beginnerMode: e.target.checked })}
            />
            {t.settings.beginner}
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={s.showNoteNames}
              onChange={(e) => s.update({ showNoteNames: e.target.checked })}
            />
            {t.settings.noteNames}
          </label>
          <label className="field">
            {t.settings.fallWindow(t.common.seconds(s.fallWindowSec))}
            <input
              type="range"
              min={1.5}
              max={8}
              step={0.5}
              value={s.fallWindowSec}
              onChange={(e) => s.update({ fallWindowSec: Number(e.target.value) })}
            />
          </label>
        </fieldset>
        <fieldset id="set-effects" data-section="effects">
          <legend>{t.settings.effects}</legend>
          <label className="check">
            <input
              type="checkbox"
              checked={s.animations}
              onChange={(e) => s.update({ animations: e.target.checked })}
            />
            {t.settings.animations}
          </label>
          <p className="help">{t.settings.animationsHelp}</p>
          {s.animations && reducedMotion && <p className="help">{t.settings.reducedMotion}</p>}
          <div className="field">
            {t.settings.quality}
            <div className="seg" role="group" aria-label={t.settings.quality}>
              {QUALITIES.map((q) => (
                <button
                  key={q}
                  className={s.visualQuality === q ? 'on' : ''}
                  aria-pressed={s.visualQuality === q}
                  disabled={!s.animations}
                  onClick={() => s.update({ visualQuality: q })}
                >
                  {t.settings[QUALITY_LABEL[q]]}
                </button>
              ))}
            </div>
          </div>
          <p className="help">{t.settings.qualityHelp}</p>
          <EffectSettings />
        </fieldset>
        <fieldset id="set-colors" data-section="colors">
          <legend>{t.settings.colors}</legend>
          <div className="colors">
            <label>
              <input
                type="color"
                value={s.rightColor}
                onChange={(e) => s.update({ rightColor: e.target.value })}
              />{' '}
              {t.common.rightHand}
            </label>
            <label>
              <input
                type="color"
                value={s.leftColor}
                onChange={(e) => s.update({ leftColor: e.target.value })}
              />{' '}
              {t.common.leftHand}
            </label>
            <button
              className="btn small"
              onClick={() => s.update({ rightColor: DEFAULT_RIGHT, leftColor: DEFAULT_LEFT })}
            >
              {t.settings.colorsDefault}
            </button>
            <button
              className="btn small"
              onClick={() => s.update({ rightColor: '#F0E442', leftColor: '#7B3FA0' })}
            >
              {t.settings.colorsContrast}
            </button>
          </div>
          {Math.abs(luminance(s.rightColor) - luminance(s.leftColor)) < 0.12 && (
            <p className="help warn-text">{t.settings.colorsWarn}</p>
          )}
        </fieldset>
        <fieldset id="set-notation" data-section="notation">
          <legend>{t.settings.notationHeading}</legend>
          <label className="check">
            <input
              type="checkbox"
              checked={s.notationChords}
              onChange={(e) => s.update({ notationChords: e.target.checked })}
            />
            {t.settings.notationChords}
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={s.notationPedal}
              onChange={(e) => s.update({ notationPedal: e.target.checked })}
            />
            {t.settings.notationPedal}
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={s.notationDynamics}
              onChange={(e) => s.update({ notationDynamics: e.target.checked })}
            />
            {t.settings.notationDynamics}
          </label>
          <p className="help">{t.settings.notationHelp}</p>
        </fieldset>
        <fieldset id="set-scoring" data-section="scoring">
          <legend>{t.settings.scoring}</legend>
          <label className="field">
            {t.settings.perfectUpTo(s.perfectMs)}
            <input
              type="range"
              min={20}
              max={120}
              step={5}
              value={s.perfectMs}
              onChange={(e) => {
                const v = Number(e.target.value);
                s.update({ perfectMs: v, goodMs: Math.max(s.goodMs, v + 10) });
              }}
            />
          </label>
          <label className="field">
            {t.settings.goodUpTo(s.goodMs)}
            <input
              type="range"
              min={60}
              max={300}
              step={10}
              value={s.goodMs}
              onChange={(e) => {
                const v = Number(e.target.value);
                s.update({ goodMs: v, perfectMs: Math.min(s.perfectMs, v - 10) });
              }}
            />
          </label>
          <label className="field">
            {t.settings.latency(s.latencyMs)}
            <input
              type="range"
              min={0}
              max={LATENCY_MAX_MS}
              step={5}
              value={s.latencyMs}
              onChange={(e) => s.update({ latencyMs: Number(e.target.value) })}
            />
          </label>
          <p className="help">{t.settings.latencyHelp}</p>
          <LatencyCalibration />
        </fieldset>
        <fieldset id="set-suggestions" data-section="suggestions">
          <legend>{t.settings.suggestions}</legend>
          <SuggestionSettings />
        </fieldset>
        <fieldset id="set-songs" data-section="songs">
          <legend>{t.settings.songs}</legend>
          <label className="field">
            {t.settings.defaultSplit(midiToName(s.splitPoint))}
            <input
              type="range"
              min={36}
              max={84}
              value={s.splitPoint}
              onChange={(e) => s.update({ splitPoint: Number(e.target.value) })}
            />
          </label>
          <p className="help">{t.settings.splitHelp}</p>
        </fieldset>
        <fieldset id="set-backup" data-section="backup">
          <legend>{t.backup.heading}</legend>
          <BackupPanel />
        </fieldset>
      </div>
    </dialog>
  );
}
