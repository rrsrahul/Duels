import {
  SUDOKU_PENALTY_MS,
  decideGoalRace,
  generateSudoku,
  toGridString,
  type DuelResult,
  type Seat,
  type SudokuResume,
  type SudokuReveal,
  type SudokuStart,
  type SudokuUpdate,
} from '@duels/shared';
import type { GameSession, SessionFactory } from './types';

interface P {
  grid: number[];
  penaltyMs: number;
  solved: boolean;
  wasFull: boolean;
  finishedAt: number | null;
}

/** The solution never leaves the server until the match is over. */
export const sudokuSession: SessionFactory = (variant, seed, ctx): GameSession => {
  const { puzzle, solution } = generateSudoku(variant, seed);
  const ps: [P, P] = [0, 1].map(() => ({ grid: puzzle.slice(), penaltyMs: 0, solved: false, wasFull: false, finishedAt: null })) as [P, P];
  const filled = (p: P) => p.grid.reduce((a, v) => a + (v ? 1 : 0), 0);

  const result = (seat: Seat): DuelResult => {
    const p = ps[seat];
    const end = p.finishedAt ?? ctx.now();
    const timeMs = (ctx.startedAt() ? end - ctx.startedAt() : 0) + p.penaltyMs;
    if (p.solved) return { outcome: 'complete', score: 81, timeMs, label: p.penaltyMs ? `Solved (+${p.penaltyMs / 1000}s)` : 'Solved' };
    return { outcome: 'playing', score: filled(p), timeMs, label: `${filled(p)}/81 filled` };
  };

  return {
    info: () => ({}),
    start() {
      for (const seat of [0, 1] as Seat[]) ctx.sendStart(seat, { puzzle: toGridString(puzzle) } satisfies SudokuStart);
    },
    input(seat, data) {
      const p = ps[seat];
      const d = data as { i?: unknown; v?: unknown } | null;
      if (p.finishedAt !== null || !d || !Number.isInteger(d.i) || !Number.isInteger(d.v)) return;
      const i = d.i as number;
      const v = d.v as number;
      if (i < 0 || i >= 81 || v < 0 || v > 9 || puzzle[i] || p.grid[i] === v) return;
      p.grid[i] = v;
      const full = p.grid.every((x) => x > 0);
      if (!full) {
        p.wasFull = false;
        return;
      }
      if (p.grid.every((x, k) => x === solution[k])) {
        p.solved = true;
        p.finishedAt = ctx.now();
        ctx.sendUpdate(seat, { solved: true, penaltyMs: p.penaltyMs } satisfies SudokuUpdate);
        ctx.finished(seat);
      } else if (!p.wasFull) {
        // Penalise once per time the grid becomes full, not per keystroke while full.
        p.wasFull = true;
        p.penaltyMs += SUDOKU_PENALTY_MS;
        ctx.sendUpdate(seat, { wrong: true, penaltyMs: p.penaltyMs } satisfies SudokuUpdate);
      }
    },
    result,
    decide: () => decideGoalRace(result(0), result(1)),
    resume: (seat): SudokuResume => ({ puzzle: toGridString(puzzle), grid: toGridString(ps[seat].grid), penaltyMs: ps[seat].penaltyMs }),
    reveal: (): SudokuReveal => ({ solution: toGridString(solution) }),
    forfeit(seat) {
      if (ps[seat].finishedAt === null) ps[seat].finishedAt = ctx.now();
    },
    dispose() {},
  };
};
