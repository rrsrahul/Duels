import { mulberry32 } from '../../rng';

export const PAIR_SYMBOLS = ['🍎', '🚀', '🎲', '🌵', '🐙', '🎧', '⚓', '🍄', '🦊', '🔔', '🌙', '🧲', '🎈', '🪐', '🐢', '🍩', '🧊', '⚡'];

export const PAIRS_VARIANTS: Record<string, { cols: number; rows: number }> = {
  '4x4': { cols: 4, rows: 4 },
  '6x6': { cols: 6, rows: 6 },
};

/** Seeded layout: symbol index per card. Same seed -> same layout for both players. */
export function pairsLayout(variant: string, seed: number): number[] {
  const { cols, rows } = PAIRS_VARIANTS[variant] ?? PAIRS_VARIANTS['4x4'];
  const n = (cols * rows) / 2;
  const cards: number[] = [];
  for (let i = 0; i < n; i++) cards.push(i, i);
  const rng = mulberry32(seed ^ 0xca2d);
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export interface PairsInfo {
  cols: number;
  rows: number;
}
/** Client -> server: flip card i. */
export interface PairsInput {
  i: number;
}
/** Server -> you after each flip. */
export interface PairsUpdate {
  i: number;
  s: number;
  /** Set when this was the second card of a turn. */
  pair?: { a: number; b: number; match: boolean };
  matched: number;
  flips: number;
}
export interface PairsResume {
  /** [index, symbol] of matched cards. */
  matched: [number, number][];
  open: [number, number] | null;
  flips: number;
}
export interface PairsReveal {
  layout: number[];
}
