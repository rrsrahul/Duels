import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, DIFFICULTY_KEYS, generateBoard, idx, minePositions, mulberry32, neighbors } from '../src';

describe('mulberry32', () => {
  it('is deterministic per seed', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const c = mulberry32(43);
    const sa = Array.from({ length: 5 }, a);
    expect(Array.from({ length: 5 }, b)).toEqual(sa);
    expect(Array.from({ length: 5 }, c)).not.toEqual(sa);
    for (const v of sa) expect(v >= 0 && v < 1).toBe(true);
  });
});

describe('generateBoard', () => {
  for (const key of DIFFICULTY_KEYS) {
    const cfg = DIFFICULTIES[key];
    it(`${key}: correct size and mine count across many seeds`, () => {
      for (let seed = 1; seed <= 200; seed++) {
        const b = generateBoard(cfg, seed);
        expect(b.width).toBe(cfg.width);
        expect(b.height).toBe(cfg.height);
        expect(b.mines.reduce((s, v) => s + v, 0)).toBe(cfg.mines);
      }
    });

    it(`${key}: start cell is always a zero with no mine around it`, () => {
      for (let seed = 1; seed <= 200; seed++) {
        const b = generateBoard(cfg, seed);
        const { x, y } = b.start;
        expect(b.mines[idx(b, x, y)]).toBe(0);
        expect(b.adjacent[idx(b, x, y)]).toBe(0);
        for (const [nx, ny] of neighbors(b, x, y)) expect(b.mines[idx(b, nx, ny)]).toBe(0);
      }
    });
  }

  it('same seed gives an identical board (shared board for both players)', () => {
    const a = generateBoard(DIFFICULTIES.expert, 123456);
    const b = generateBoard(DIFFICULTIES.expert, 123456);
    expect(Array.from(a.mines)).toEqual(Array.from(b.mines));
    expect(a.start).toEqual(b.start);
    const c = generateBoard(DIFFICULTIES.expert, 654321);
    expect(Array.from(c.mines)).not.toEqual(Array.from(a.mines));
  });

  it('adjacency counts match mine layout', () => {
    const b = generateBoard(DIFFICULTIES.intermediate, 7);
    for (let y = 0; y < b.height; y++) {
      for (let x = 0; x < b.width; x++) {
        const expected = neighbors(b, x, y).filter(([nx, ny]) => b.mines[idx(b, nx, ny)]).length;
        expect(b.adjacent[idx(b, x, y)]).toBe(expected);
      }
    }
  });

  it('rejects impossible configs', () => {
    expect(() => generateBoard({ width: 3, height: 3, mines: 1 }, 1)).toThrow();
    expect(() => generateBoard({ width: 9, height: 9, mines: 0 }, 1)).toThrow();
    expect(() => generateBoard({ width: 2, height: 9, mines: 1 }, 1)).toThrow();
  });

  it('minePositions lists every mine', () => {
    const b = generateBoard(DIFFICULTIES.beginner, 99);
    const ps = minePositions(b);
    expect(ps).toHaveLength(10);
    for (const p of ps) expect(b.mines[idx(b, p.x, p.y)]).toBe(1);
  });
});
