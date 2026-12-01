/**
 * Abwechslung in den Vorschlägen: gewichtetes Ziehen mit „Temperatur“ und ein Gedächtnis der letzten Würfe.
 * Der Zufall kommt als Parameter herein (Rng), damit Tests mit festem Seed reproduzierbar sind.
 */

/** Zufallszahl in [0, 1), wie Math.random */
export type Rng = () => number;

/** Kleiner deterministischer Generator (mulberry32) für Tests. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), a | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Woran ein Akkord wiedererkannt wird: an seiner Stufe und (schwächer) am Grundton */
export interface ChordIdent {
  numeral: string;
  rootPc: number;
}

interface MemoryEntry {
  played: ChordIdent | null;
  shown: ChordIdent[];
}

/** Ringpuffer der letzten Würfe: was gespielt und was vorgeschlagen wurde. */
export class SuggestionMemory {
  private readonly entries: MemoryEntry[] = [];

  constructor(readonly capacity = 12) {}

  get size(): number {
    return this.entries.length;
  }

  push(played: ChordIdent | null, shown: readonly ChordIdent[]): void {
    const id = (c: ChordIdent): ChordIdent => ({ numeral: c.numeral, rootPc: c.rootPc });
    this.entries.push({ played: played && id(played), shown: shown.map(id) });
    if (this.entries.length > this.capacity) this.entries.shift();
  }

  /** Letzten Wurf verwerfen (z. B. wenn ein Akkord erst nach und nach gegriffen wurde) */
  pop(): void {
    this.entries.pop();
  }

  clear(): void {
    this.entries.length = 0;
  }

  /** Zuletzt an erster Stelle vorgeschlagener Akkord */
  get lastTop(): ChordIdent | null {
    return this.entries[this.entries.length - 1]?.shown[0] ?? null;
  }

  /** Stufen der zuletzt gespielten Akkorde, ältester zuerst */
  get playedNumerals(): string[] {
    return this.entries.flatMap((e) => (e.played ? [e.played.numeral] : []));
  }

  /**
   * Wie „verbraucht“ ist ein Akkord? 0 = lange nicht vorgekommen. Gespielte und oben gezeigte Akkorde zählen
   * stärker als die übrigen Vorschläge, derselbe Grundton halb so stark wie dieselbe Stufe.
   */
  staleness(c: ChordIdent): number {
    let sum = 0;
    const match = (x: ChordIdent | null | undefined): number =>
      !x ? 0 : x.numeral === c.numeral ? 1 : x.rootPc === c.rootPc ? 0.5 : 0;
    for (let age = 0; age < this.entries.length; age++) {
      const e = this.entries[this.entries.length - 1 - age]!;
      const decay = 0.8 ** age;
      sum += decay * match(e.played);
      e.shown.forEach((x, i) => (sum += decay * match(x) * (i === 0 ? 1 : 0.25)));
    }
    return sum;
  }
}

export interface DrawOptions {
  /** 0 = vorhersehbar (reines Sortieren) bis 1 = überraschend */
  variety: number;
  rng: Rng;
  memory?: SuggestionMemory | undefined;
}

type Weighted = ChordIdent & { probability: number };

/**
 * Zieht `count` Akkorde ohne Zurücklegen. Die Wahrscheinlichkeiten bleiben die Basis, werden aber mit
 * p^(1 − 0,8·Abwechslung) abgeflacht und nach dem Gedächtnis gewichtet. Bei 0: die wahrscheinlichsten, sortiert.
 */
export function drawChords<T extends Weighted>(pool: readonly T[], count: number, opts: DrawOptions): T[] {
  const sorted = [...pool].sort((a, b) => b.probability - a.probability);
  const v = Math.min(1, Math.max(0, opts.variety));
  if (v === 0) return sorted.slice(0, count);
  const keyed = sorted.map((c) => {
    const stale = opts.memory?.staleness(c) ?? 0;
    const w = Math.max(c.probability, 1e-6) ** (1 - 0.8 * v) / (1 + 2.5 * v * stale);
    // Efraimidis/Spirakis: Reihenfolge nach −ln(u)/w entspricht gewichtetem Ziehen ohne Zurücklegen
    return { c, k: -Math.log(1 - opts.rng()) / w };
  });
  keyed.sort((a, b) => a.k - b.k);
  const out = keyed.slice(0, count).map((x) => x.c);
  // Was eben ganz oben stand, steht nicht sofort wieder oben
  const last = opts.memory?.lastTop;
  if (last && out.length > 1 && out[0]!.numeral === last.numeral) out.splice(1, 0, out.shift()!);
  return out;
}
