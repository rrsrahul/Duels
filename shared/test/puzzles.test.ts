import { describe, expect, it } from 'vitest';
import { correctTiles, generateSudoku, pairsLayout, replay, slideEngine as S, sudokuSolutionCount, sudokuSolve } from '../src';

describe('pairs layout', () => {
  it('has every symbol exactly twice and is seed-deterministic', () => {
    const a = pairsLayout('4x4', 11);
    expect(a).toHaveLength(16);
    for (let s = 0; s < 8; s++) expect(a.filter((x) => x === s)).toHaveLength(2);
    expect(pairsLayout('4x4', 11)).toEqual(a);
    expect(pairsLayout('4x4', 12)).not.toEqual(a);
    expect(pairsLayout('6x6', 1)).toHaveLength(36);
  });
});

describe('slide engine', () => {
  it('scrambles to an unsolved, deterministic start', () => {
    const a = S.create(3, '3x3');
    expect(a.solved).toBe(false);
    expect(S.view(a)).toEqual(S.view(S.create(3, '3x3')));
    expect(S.create(3, '4x4').tiles).toHaveLength(16);
  });

  it('clicking a cell in the gap row slides the whole line', () => {
    const s = S.create(1, '3x3');
    s.tiles = [1, 2, 3, 4, 5, 6, 0, 7, 8];
    s.gap = 6;
    S.step(s, [{ c: 8 }]);
    expect(s.tiles).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 0]);
    expect(s.solved).toBe(true);
    expect(S.status(s)).toBe('complete');
    expect(s.moves).toBe(2);
  });

  it('arrow keys move the tile opposite the gap; invalid moves do nothing', () => {
    const s = S.create(1, '3x3');
    s.tiles = [1, 2, 3, 4, 5, 6, 7, 0, 8];
    s.gap = 7;
    S.step(s, [{ d: 3 }]); // left: tile to the right of the gap moves left
    expect(s.tiles).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 0]);
    const t = S.create(1, '3x3');
    t.tiles = [1, 2, 3, 4, 5, 6, 7, 8, 0];
    t.gap = 8;
    t.solved = false;
    S.step(t, [{ d: 0 }]); // up: nothing below the gap
    expect(t.moves).toBe(0);
  });

  it('scores correctly placed tiles and replays deterministically', () => {
    expect(correctTiles([1, 2, 3, 4, 5, 6, 7, 8, 0])).toBe(8);
    const log = [{ t: 1, i: { d: 0 as const } }, { t: 2, i: { c: 0 } }];
    expect(S.view(replay(S, 9, '3x3', log, 5))).toEqual(S.view(replay(S, 9, '3x3', log, 5)));
  });
});

describe('sudoku generator', () => {
  for (const v of ['easy', 'medium', 'hard']) {
    it(`${v}: unique solution that matches the stored one`, () => {
      const { puzzle, solution } = generateSudoku(v, 1234);
      expect(sudokuSolutionCount(puzzle)).toBe(1);
      expect(sudokuSolve(puzzle)).toEqual(solution);
      for (let i = 0; i < 81; i++) if (puzzle[i]) expect(puzzle[i]).toBe(solution[i]);
      const clues = puzzle.filter(Boolean).length;
      expect(clues).toBeGreaterThanOrEqual(v === 'easy' ? 40 : v === 'medium' ? 32 : 27);
      expect(clues).toBeLessThanOrEqual(v === 'easy' ? 45 : v === 'medium' ? 40 : 36);
    });
  }

  it('is seed-deterministic', () => {
    expect(generateSudoku('medium', 5).puzzle).toEqual(generateSudoku('medium', 5).puzzle);
  });

  it('solution is a valid grid', () => {
    const { solution: s } = generateSudoku('easy', 77);
    for (let k = 0; k < 9; k++) {
      const row = new Set(s.slice(k * 9, k * 9 + 9));
      const col = new Set(Array.from({ length: 9 }, (_, r) => s[r * 9 + k]));
      const box = new Set(Array.from({ length: 9 }, (_, j) => s[(Math.floor(k / 3) * 3 + Math.floor(j / 3)) * 9 + (k % 3) * 3 + (j % 3)]));
      expect(row.size).toBe(9);
      expect(col.size).toBe(9);
      expect(box.size).toBe(9);
    }
  });
});
