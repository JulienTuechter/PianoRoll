import { useRef, useState, type KeyboardEvent } from 'react';
import { pc, sameKey, type Mode, type MusicalKey } from '../../../core/key-detection/key';
import { CIRCLE, circleIndex, circleLabel, relativeKey } from '../../../core/theory/music';
import { keyName } from '../../../i18n/music';
import { useT } from '../../i18n';

const SIZE = 400;
const MID = SIZE / 2;
const RING: Record<Mode, { inner: number; outer: number }> = {
  major: { inner: 128, outer: 196 },
  minor: { inner: 66, outer: 126 },
};
const STEP = Math.PI / 6;

const point = (r: number, a: number): [number, number] => [MID + r * Math.sin(a), MID - r * Math.cos(a)];

/** Kreissektor um Position i (Uhrzeit), zwischen zwei Radien */
function sector(i: number, inner: number, outer: number): string {
  const a0 = (i - 0.5) * STEP;
  const a1 = (i + 0.5) * STEP;
  const p = (r: number, a: number) =>
    point(r, a)
      .map((x) => x.toFixed(2))
      .join(' ');
  return `M${p(outer, a0)}A${outer} ${outer} 0 0 1 ${p(outer, a1)}L${p(inner, a1)}A${inner} ${inner} 0 0 0 ${p(inner, a0)}Z`;
}

/**
 * Quintenzirkel: Dur außen, Moll innen. Bedienung wie eine Radiogruppe: Pfeile links/rechts gehen im Kreis,
 * hoch/runter wechselt zwischen Dur und Moll. Mit `confirm` wählt erst Eingabe/Leertaste (für Aufgaben).
 */
export function Circle({
  value,
  onPick,
  confirm = false,
  hints = false,
  center,
}: {
  value: MusicalKey | null;
  onPick: (k: MusicalKey) => void;
  confirm?: boolean;
  /** Nachbarn der gewählten Tonart beschriften (Dominante, Subdominante, Parallele) */
  hints?: boolean;
  center?: string;
}) {
  const t = useT();
  const [focus, setFocus] = useState<MusicalKey>(value ?? { tonicPc: 0, mode: 'major' });
  const items = useRef(new Map<string, SVGGElement>());
  const id = (k: MusicalKey) => `${k.tonicPc}-${k.mode}`;

  const hintFor = (k: MusicalKey): 'relative' | 'dominant' | 'subdominant' | null => {
    if (!hints || !value) return null;
    if (sameKey(k, relativeKey(value))) return 'relative';
    if (k.mode !== value.mode) return null;
    const d = pc(circleIndex(k) - circleIndex(value));
    return d === 1 ? 'dominant' : d === 11 ? 'subdominant' : null;
  };

  const move = (k: MusicalKey) => {
    setFocus(k);
    items.current.get(id(k))?.focus();
    if (!confirm) onPick(k);
  };
  const onKeyDown = (e: KeyboardEvent<SVGGElement>, k: MusicalKey) => {
    const i = circleIndex(k);
    const at = (j: number, mode: Mode) => CIRCLE[pc(j)]![mode];
    const next: Record<string, MusicalKey> = {
      ArrowRight: at(i + 1, k.mode),
      ArrowLeft: at(i - 1, k.mode),
      ArrowUp: at(i, 'major'),
      ArrowDown: at(i, 'minor'),
      Home: at(0, k.mode),
    };
    const target = next[e.key];
    if (target) {
      e.preventDefault();
      move(target);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onPick(k);
    }
  };

  return (
    <svg
      className="circle"
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="radiogroup"
      aria-label={t.theory.circle}
      data-testid="circle"
    >
      {(['major', 'minor'] as const).map((mode) =>
        CIRCLE.map((c, i) => {
          const k = c[mode];
          const { inner, outer } = RING[mode];
          const [x, y] = point((inner + outer) / 2, i * STEP);
          const selected = sameKey(k, value);
          const hint = hintFor(k);
          return (
            <g
              key={id(k)}
              ref={(el) => {
                if (el) items.current.set(id(k), el);
                else items.current.delete(id(k));
              }}
              className={`circle-key ${mode}${selected ? ' on' : ''}${hint ? ' hinted' : ''}`}
              role="radio"
              aria-checked={selected}
              aria-label={keyName(k, t) + (hint ? `, ${t.theory.circleHints[hint]}` : '')}
              tabIndex={sameKey(k, focus) ? 0 : -1}
              onClick={() => {
                setFocus(k);
                onPick(k);
              }}
              onKeyDown={(e) => onKeyDown(e, k)}
            >
              <path d={sector(i, inner + 1, outer - 1)} />
              <text x={x} y={hint ? y - 6 : y} aria-hidden="true">
                {circleLabel(k)}
              </text>
              {hint && (
                <text className="circle-hint" x={x} y={y + 13} aria-hidden="true">
                  {t.theory.circleHintsShort[hint]}
                </text>
              )}
            </g>
          );
        }),
      )}
      {center && (
        <text className="circle-center" x={MID} y={MID} aria-hidden="true">
          {center}
        </text>
      )}
    </svg>
  );
}
