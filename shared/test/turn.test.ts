import { describe, expect, it } from 'vitest';
import { connect4Rules as C, tictactoeRules as T } from '../src';

const empty = (n: number) => new Array(n).fill(-1);

describe('four in a row rules', () => {
  it('drops to the lowest free cell and rejects full columns', () => {
    const b = empty(42);
    expect(C.target(b, { c: 3 })).toBe(38);
    for (let y = 0; y < 6; y++) b[y * 7 + 3] = 0;
    expect(C.target(b, { c: 3 })).toBe(-1);
  });

  it('finds horizontal, vertical and both diagonals', () => {
    const h = empty(42);
    [35, 36, 37, 38].forEach((i) => (h[i] = 1));
    expect(C.winLine(h, 37, 1)).toEqual([35, 36, 37, 38]);
    const v = empty(42);
    [14, 21, 28, 35].forEach((i) => (v[i] = 0));
    expect(C.winLine(v, 14, 0)).toEqual([14, 21, 28, 35]);
    const d = empty(42);
    [35, 29, 23, 17].forEach((i) => (d[i] = 0)); // up-right
    expect(C.winLine(d, 23, 0)).toEqual([17, 23, 29, 35]);
    const d2 = empty(42);
    [14, 22, 30, 38].forEach((i) => (d2[i] = 1)); // down-right
    expect(C.winLine(d2, 22, 1)).toEqual([14, 22, 30, 38]);
    const three = empty(42);
    [35, 36, 37].forEach((i) => (three[i] = 1));
    expect(C.winLine(three, 36, 1)).toBeNull();
  });

  it('does not wrap rows', () => {
    const b = empty(42);
    [5, 6, 7, 8].forEach((i) => (b[i] = 0));
    expect(C.winLine(b, 6, 0)).toBeNull();
  });

  it('validates moves', () => {
    expect(C.isMove({ c: 6 })).toBe(true);
    expect(C.isMove({ c: 7 })).toBe(false);
    expect(C.isMove({ c: '1' })).toBe(false);
  });
});

describe('tic-tac-toe rules', () => {
  it('lines and occupied cells', () => {
    const b = empty(9);
    [0, 4, 8].forEach((i) => (b[i] = 0));
    expect(T.winLine(b, 4, 0)).toEqual([0, 4, 8]);
    expect(T.target(b, { i: 4 })).toBe(-1);
    expect(T.target(b, { i: 1 })).toBe(1);
  });
});
