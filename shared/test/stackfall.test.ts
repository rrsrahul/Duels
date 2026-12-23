import { describe, expect, it } from 'vitest';
import { replay, shapeCells, stackfallEngine as E, type StackInput, type TimedInput } from '../src';

const log = (pairs: [number, StackInput['a']][]): TimedInput<StackInput>[] => pairs.map(([t, a]) => ({ t, i: { a } }));

describe('stackfall engine', () => {
  it('is deterministic, and rendering does not change state', () => {
    const l = log([[5, 'L'], [6, 'L'], [10, 'CW'], [12, 'HD'], [20, 'R'], [22, 'HD'], [40, 'HD']]);
    const a = replay(E, 42, 'standard', l, 120);
    const b = replay(E, 42, 'standard', l, 120);
    E.view(a);
    E.view(a);
    expect(E.view(a)).toEqual(E.view(b));
  });

  it('deals every shape once per bag of seven', () => {
    const s = E.create(9, 'standard');
    const firstSeven = [s.piece.k, ...s.queue.slice(0, 6)];
    expect([...firstSeven].sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('gravity moves the piece down one row per second at level 0', () => {
    const s = E.create(1, 'standard');
    const y0 = s.piece.y;
    for (let i = 0; i < 30; i++) E.step(s, []);
    expect(s.piece.y).toBe(y0 + 1);
  });

  it('hard drop locks the piece at the bottom and scores', () => {
    const s = E.create(1, 'standard');
    E.step(s, [{ a: 'HD' }]);
    expect(s.score).toBeGreaterThan(0);
    expect(s.grid.slice((s.h - 1) * s.w).some((v) => v > 0)).toBe(true);
  });

  it('clears a full line and scores it', () => {
    const s = E.create(1, 'standard');
    // Fill the bottom row except the 4 cells the bar will fill.
    s.piece = { k: 0, r: 0, x: 0, y: -1 };
    for (let x = 4; x < s.w; x++) s.grid[(s.h - 1) * s.w + x] = 1;
    const before = s.score;
    E.step(s, [{ a: 'HD' }]);
    expect(s.lines).toBe(1);
    expect(s.score - before).toBeGreaterThanOrEqual(100);
    expect(s.grid.slice((s.h - 1) * s.w).every((v) => v === 0)).toBe(true);
  });

  it('walls block movement and rotation kicks off walls', () => {
    const s = E.create(1, 'standard');
    for (let i = 0; i < 10; i++) E.step(s, [{ a: 'L' }]);
    expect(Math.min(...shapeCells(s.piece).map(([x]) => x))).toBe(0);
    E.step(s, [{ a: 'CW' }]);
    for (const [x] of shapeCells(s.piece)) expect(x).toBeGreaterThanOrEqual(0);
  });

  it('tops out when pieces stack to the top', () => {
    const s = E.create(3, 'standard');
    for (let i = 0; i < 200 && s.alive; i++) E.step(s, [{ a: 'HD' }]);
    expect(s.alive).toBe(false);
    expect(E.status(s)).toBe('failed');
  });
});
