import { useEffect, useState } from 'react';
import { useApp } from '../store/app-store';

/** So lange ohne Mausbewegung, bis die Bedienelemente beim Spielen ausblenden */
const IDLE_MS = 1800;

/**
 * Wie die Kopf- und Taktleiste gerade stehen:
 * - `docked`: normal über der Bühne (gestoppt, pausiert, Dialog offen),
 * - `hidden`: beim Spielen bei ruhender Maus ausgeblendet; die Bühne reicht dann bis ganz nach oben,
 * - `overlay`: beim Spielen durch die Maus zurückgeholt; sie liegen über der Bühne, statt sie wieder
 *   zu verkleinern, damit die fallenden Noten nicht bei jeder Mausbewegung springen.
 */
export type ChromeState = 'docked' | 'hidden' | 'overlay';

/**
 * Spielmodus: Läuft das Stück (oder eine Aufnahme) und ruht die Maus, blenden Kopfleiste, Taktleiste und
 * Seitenleiste aus und geben ihren Platz frei. Jede Mausbewegung, ein Klick oder Fokus per Tastatur holt
 * sie zurück. Tastendrücke zählen nicht: die Computertastatur ist der Simulator.
 */
export function useImmersive(): ChromeState {
  const playing = useApp((s) => s.transport === 'playing' || s.recording !== null);
  const dialogOpen = useApp((s) => s.settingsOpen || s.libraryOpen || s.resultsOpen || s.take !== null);
  const [idle, setIdle] = useState(false);
  /** Einmal ausgeblendet, bleibt die Leiste bis zum Stoppen über der Bühne (kein Größensprung) */
  const [lifted, setLifted] = useState(false);

  useEffect(() => {
    if (!playing || dialogOpen) return;
    const sleep = () => {
      setIdle(true);
      setLifted(true);
    };
    let timer = window.setTimeout(sleep, IDLE_MS);
    const wake = () => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(sleep, IDLE_MS);
    };
    window.addEventListener('pointermove', wake, { passive: true });
    window.addEventListener('pointerdown', wake, { passive: true });
    window.addEventListener('focusin', wake);
    return () => {
      // Beim Stoppen, Pausieren oder Öffnen eines Dialogs sofort wieder alles zeigen
      setIdle(false);
      setLifted(false);
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('focusin', wake);
    };
  }, [playing, dialogOpen]);

  if (!playing || dialogOpen) return 'docked';
  if (idle) return 'hidden';
  return lifted ? 'overlay' : 'docked';
}
