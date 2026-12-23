import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, chord, createPlayerGame, generateBoard, idx, isCleared, reveal, revealedCells, safeCellCount } from '../src';
import { boardFrom } from './helpers';

const map = [
  '....*',
  '....*',
  '.....',
  '**...',
  '.....',
];

describe('reveal', () => {
  it('flood fills from a zero cell and stops at numbers', () => {
    const b = boardFrom(map);
    const g = createPlayerGame(b);
    const r = reveal(b, g, 0, 0);
    expect(r.status).toBe('playing');
    // Never returns mines.
    for (const c of r.revealed) expect(b.mines[idx(b, c.x, c.y)]).toBe(0);
    // (0,0) zero, (3,0) is a number border cell (adjacent to mine at (4,0)).
    const keys = new Set(r.revealed.map((c) => `${c.x},${c.y}`));
    expect(keys.has('0,0')).toBe(true);
    expect(keys.has('3,0')).toBe(true);
    expect(keys.has('4,0')).toBe(false);
    // Row 2 is all numbers here, so the fill stops before reaching the bottom rows.
    expect(keys.has('0,2')).toBe(true);
    expect(keys.has('0,4')).toBe(false);
    expect(g.revealedCount).toBe(r.revealed.length);
  });

  it('revealing a number shows only that cell', () => {
    const b = boardFrom(map);
    const g = createPlayerGame(b);
    const r = reveal(b, g, 3, 0);
    expect(r.revealed).toEqual([{ x: 3, y: 0, n: 2 }]);
  });

  it('hitting a mine explodes and reveals nothing', () => {
    const b = boardFrom(map);
    const g = createPlayerGame(b);
    const r = reveal(b, g, 4, 0);
    expect(r.status).toBe('exploded');
    expect(r.hit).toEqual({ x: 4, y: 0 });
    expect(r.revealed).toEqual([]);
    // Further actions are no-ops.
    expect(reveal(b, g, 0, 0).changed).toBe(false);
  });

  it('ignores out of bounds, non-integer and repeated reveals', () => {
    const b = boardFrom(map);
    const g = createPlayerGame(b);
    expect(reveal(b, g, -1, 0).changed).toBe(false);
    expect(reveal(b, g, 5, 0).changed).toBe(false);
    expect(reveal(b, g, 0.5, 0).changed).toBe(false);
    expect(reveal(b, g, NaN, 0).changed).toBe(false);
    reveal(b, g, 3, 0);
    expect(reveal(b, g, 3, 0).changed).toBe(false);
  });

  it('detects a clear when every safe cell is revealed', () => {
    const b = boardFrom(map);
    const g = createPlayerGame(b);
    let last;
    for (let y = 0; y < b.height; y++)
      for (let x = 0; x < b.width; x++) if (!b.mines[idx(b, x, y)]) last = reveal(b, g, x, y);
    expect(isCleared(b, g)).toBe(true);
    expect(g.status).toBe('cleared');
    expect(last!.status).toBe('cleared');
    expect(g.revealedCount).toBe(safeCellCount(b));
  });

  it('flood fill from the generated start area on real presets', () => {
    for (const cfg of Object.values(DIFFICULTIES)) {
      const b = generateBoard(cfg, 2024);
      const g = createPlayerGame(b);
      const r = reveal(b, g, b.start.x, b.start.y);
      expect(r.revealed.length).toBeGreaterThanOrEqual(9);
      expect(revealedCells(b, g)).toHaveLength(g.revealedCount);
    }
  });
});

describe('chord', () => {
  // Mine at (1,1); (0,0) is a 1.
  const b = boardFrom(['...', '.*.', '...', '...'], { x: 0, y: 3 });

  it('reveals neighbours when flag count matches', () => {
    const g = createPlayerGame(b);
    reveal(b, g, 0, 0);
    const r = chord(b, g, 0, 0, [{ x: 1, y: 1 }]);
    expect(r.status).toBe('playing');
    const keys = r.revealed.map((c) => `${c.x},${c.y}`).sort();
    expect(keys).toEqual(['0,1', '1,0']);
  });

  it('does nothing when flag count does not match', () => {
    const g = createPlayerGame(b);
    reveal(b, g, 0, 0);
    expect(chord(b, g, 0, 0, []).changed).toBe(false);
    expect(chord(b, g, 0, 0, [{ x: 1, y: 1 }, { x: 1, y: 0 }]).changed).toBe(false);
  });

  it('ignores flags that are not neighbours or are revealed', () => {
    const g = createPlayerGame(b);
    reveal(b, g, 0, 0);
    // (2,2) not a neighbour of (0,0); (0,0) itself is revealed.
    expect(chord(b, g, 0, 0, [{ x: 2, y: 2 }]).changed).toBe(false);
    expect(chord(b, g, 0, 0, [{ x: 0, y: 0 }]).changed).toBe(false);
  });

  it('explodes on a wrong flag', () => {
    const g = createPlayerGame(b);
    reveal(b, g, 0, 0);
    const r = chord(b, g, 0, 0, [{ x: 1, y: 0 }]);
    expect(r.status).toBe('exploded');
    expect(r.hit).toEqual({ x: 1, y: 1 });
  });

  it('does nothing on an unrevealed cell', () => {
    const g = createPlayerGame(b);
    expect(chord(b, g, 0, 0, [{ x: 1, y: 1 }]).changed).toBe(false);
  });

  it('can finish the game', () => {
    const g = createPlayerGame(b);
    reveal(b, g, 0, 3); // floods bottom two rows
    for (const [x, y] of [[0, 0], [1, 0], [2, 0], [0, 1]]) reveal(b, g, x, y);
    // Only (2,1) remains; chording (2,0) reveals it.
    const r = chord(b, g, 2, 0, [{ x: 1, y: 1 }]);
    expect(r.status).toBe('cleared');
  });
});
