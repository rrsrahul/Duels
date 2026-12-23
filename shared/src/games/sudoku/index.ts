import { mulberry32 } from '../../rng';

/** Bitmask solver over an 81-char board ('0' = empty). Returns up to `limit` solutions counted; fills `out` with the first. */
function solveCount(cells: number[], limit: number, out?: number[]): number {
  const rows = new Array(9).fill(0);
  const cols = new Array(9).fill(0);
  const boxes = new Array(9).fill(0);
  const b = (i: number) => Math.floor(Math.floor(i / 9) / 3) * 3 + Math.floor((i % 9) / 3);
  for (let i = 0; i < 81; i++) {
    const v = cells[i];
    if (v) {
      const m = 1 << v;
      if (rows[Math.floor(i / 9)] & m || cols[i % 9] & m || boxes[b(i)] & m) return 0;
      rows[Math.floor(i / 9)] |= m;
      cols[i % 9] |= m;
      boxes[b(i)] |= m;
    }
  }
  const grid = cells.slice();
  let count = 0;
  const rec = (): boolean => {
    // Pick the empty cell with the fewest candidates.
    let best = -1;
    let bestMask = 0;
    let bestN = 10;
    for (let i = 0; i < 81; i++) {
      if (grid[i]) continue;
      const used = rows[Math.floor(i / 9)] | cols[i % 9] | boxes[b(i)];
      const mask = ~used & 0x3fe;
      let n = 0;
      for (let m = mask; m; m &= m - 1) n++;
      if (n < bestN) {
        bestN = n;
        best = i;
        bestMask = mask;
        if (n <= 1) break;
      }
    }
    if (best === -1) {
      count++;
      if (out && count === 1) for (let i = 0; i < 81; i++) out[i] = grid[i];
      return count >= limit;
    }
    for (let v = 1; v <= 9; v++) {
      const m = 1 << v;
      if (!(bestMask & m)) continue;
      const r = Math.floor(best / 9);
      const c = best % 9;
      const bx = b(best);
      grid[best] = v;
      rows[r] |= m;
      cols[c] |= m;
      boxes[bx] |= m;
      if (rec()) return true;
      grid[best] = 0;
      rows[r] &= ~m;
      cols[c] &= ~m;
      boxes[bx] &= ~m;
    }
    return false;
  };
  rec();
  return count;
}

export function sudokuSolve(cells: number[]): number[] | null {
  const out = new Array(81).fill(0);
  return solveCount(cells, 1, out) ? out : null;
}

export function sudokuSolutionCount(cells: number[], limit = 2): number {
  return solveCount(cells, limit);
}

const CLUES: Record<string, number> = { easy: 40, medium: 32, hard: 27 };

/** Seeded puzzle with a unique solution. */
export function generateSudoku(variant: string, seed: number): { puzzle: number[]; solution: number[] } {
  const rng = mulberry32(seed ^ 0x5d0c);
  // Random full grid: seed the three diagonal boxes, then solve.
  const g = new Array(81).fill(0);
  for (let box = 0; box < 3; box++) {
    const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    for (let i = 8; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [digits[i], digits[j]] = [digits[j], digits[i]];
    }
    for (let k = 0; k < 9; k++) g[(box * 3 + Math.floor(k / 3)) * 9 + box * 3 + (k % 3)] = digits[k];
  }
  const solution = sudokuSolve(g)!;
  const puzzle = solution.slice();
  const order = Array.from({ length: 81 }, (_, i) => i);
  for (let i = 80; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const target = CLUES[variant] ?? CLUES.easy;
  let clues = 81;
  for (const i of order) {
    if (clues <= target) break;
    const keep = puzzle[i];
    puzzle[i] = 0;
    if (sudokuSolutionCount(puzzle) !== 1) puzzle[i] = keep;
    else clues--;
  }
  return { puzzle, solution };
}

export const toGridString = (cells: number[]) => cells.join('');
export const fromGridString = (s: string) => Array.from(s, (c) => c.charCodeAt(0) - 48);

/** Client -> server: set cell i to v (0 clears). */
export interface SudokuInput {
  i: number;
  v: number;
}
export interface SudokuStart {
  puzzle: string;
}
/** Server -> you. */
export interface SudokuUpdate {
  /** Your board became full but is not correct; penalty applied. */
  wrong?: boolean;
  penaltyMs: number;
  solved?: boolean;
}
export interface SudokuResume {
  puzzle: string;
  grid: string;
  penaltyMs: number;
}
export interface SudokuReveal {
  solution: string;
}
export const SUDOKU_PENALTY_MS = 30_000;
