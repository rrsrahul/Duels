import { decideGoalRace } from '../../platform/decide';
import type { LiveEngine } from '../../platform/live';
import { mulberry32 } from '../../rng';

/** Click a cell (slides the whole line toward the gap) or press a direction (moves a tile into the gap). */
export type SlideInput = { c: number } | { d: 0 | 1 | 2 | 3 };

export interface SlideState {
  n: number;
  /** tiles[cell] = tile number 1..n*n-1, 0 = gap */
  tiles: number[];
  gap: number;
  moves: number;
  solved: boolean;
}

export interface SlideView {
  n: number;
  tiles: number[];
  moves: number;
  solved: boolean;
}

const SIZES: Record<string, number> = { '3x3': 3, '4x4': 4 };
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

const isSolved = (t: number[]) => t.every((v, i) => (i === t.length - 1 ? v === 0 : v === i + 1));
export const correctTiles = (t: number[]) => t.reduce((a, v, i) => a + (v !== 0 && v === i + 1 ? 1 : 0), 0);

/** Move the tile at `cell` into the gap if adjacent. */
function swapIntoGap(s: SlideState, cell: number) {
  s.tiles[s.gap] = s.tiles[cell];
  s.tiles[cell] = 0;
  s.gap = cell;
  s.moves++;
}

export const slideEngine: LiveEngine<SlideState, SlideInput, SlideView> = {
  hz: 20,
  durationMs: 300_000,
  create(seed, variant) {
    const n = SIZES[variant] ?? 3;
    const tiles = Array.from({ length: n * n }, (_, i) => (i === n * n - 1 ? 0 : i + 1));
    const s: SlideState = { n, tiles, gap: n * n - 1, moves: 0, solved: false };
    // Random walk from solved: always solvable. Avoid undoing the previous step.
    const rng = mulberry32(seed ^ 0x51de);
    const steps = n === 3 ? 80 : 200;
    let prev = -1;
    for (let k = 0; k < steps || isSolved(s.tiles); k++) {
      const gx = s.gap % n;
      const gy = Math.floor(s.gap / n);
      const opts: number[] = [];
      for (let d = 0; d < 4; d++) {
        const x = gx + DX[d];
        const y = gy + DY[d];
        if (x >= 0 && y >= 0 && x < n && y < n && y * n + x !== prev) opts.push(y * n + x);
      }
      const pick = opts[Math.floor(rng() * opts.length)];
      prev = s.gap;
      swapIntoGap(s, pick);
    }
    s.moves = 0;
    return s;
  },
  isInput(x): x is SlideInput {
    const o = x as Record<string, unknown> | null;
    if (!o || typeof o !== 'object') return false;
    if ('c' in o) return Number.isInteger(o.c) && (o.c as number) >= 0 && (o.c as number) < 16;
    return o.d === 0 || o.d === 1 || o.d === 2 || o.d === 3;
  },
  step(s, inputs) {
    for (const i of inputs) {
      if (s.solved) return;
      const { n } = s;
      const gx = s.gap % n;
      const gy = Math.floor(s.gap / n);
      if ('d' in i) {
        // Arrow moves a tile *in* that direction, i.e. the tile on the opposite side of the gap.
        const x = gx - DX[i.d];
        const y = gy - DY[i.d];
        if (x >= 0 && y >= 0 && x < n && y < n) swapIntoGap(s, y * n + x);
      } else {
        if (i.c >= n * n) continue;
        const cx = i.c % n;
        const cy = Math.floor(i.c / n);
        if (cx === gx && cy !== gy) {
          const step = cy > gy ? 1 : -1;
          for (let y = gy + step; y !== cy + step; y += step) swapIntoGap(s, y * n + gx);
        } else if (cy === gy && cx !== gx) {
          const step = cx > gx ? 1 : -1;
          for (let x = gx + step; x !== cx + step; x += step) swapIntoGap(s, gy * n + x);
        }
      }
      if (isSolved(s.tiles)) s.solved = true;
    }
  },
  status: (s) => (s.solved ? 'complete' : 'playing'),
  score: (s) => correctTiles(s.tiles),
  view: (s) => ({ n: s.n, tiles: s.tiles.slice(), moves: s.moves, solved: s.solved }),
  label: (s, o) => (o === 'complete' ? `Solved in ${s.moves} moves` : `${correctTiles(s.tiles)}/${s.n * s.n - 1} placed`),
  decide: decideGoalRace,
};
