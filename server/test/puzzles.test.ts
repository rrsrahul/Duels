import { generateSudoku, pairsLayout, type PairsUpdate, type SudokuUpdate } from '@duels/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { harness, once, quickMatch, type Harness } from './helpers';

let h: Harness;
beforeEach(async () => {
  h = await harness();
});
afterEach(() => h.close());

describe('pairs (hidden race)', () => {
  it('does not leak the layout; clearing every pair wins', async () => {
    const { a, b, startA, match } = await quickMatch(h, 'pairs', '4x4');
    expect(JSON.stringify(startA)).not.toContain('layout');
    const layout = pairsLayout('4x4', match.seed);
    const first = await new Promise<PairsUpdate>((res) => {
      a.once('game:update', (u) => res(u as PairsUpdate));
      a.emit('game:input', { i: 0 });
    });
    expect(first.s).toBe(layout[0]);
    expect(first.pair).toBeUndefined();
    // Then solve it properly: pick each symbol's two positions.
    const over = once(b, 'match:over');
    const fin = once(b, 'opponent:finished');
    const pos = new Map<number, number[]>();
    layout.forEach((s, i) => pos.set(s, [...(pos.get(s) ?? []), i]));
    // card 0 is open: finish its pair first
    const partner = pos.get(layout[0])!.find((i) => i !== 0)!;
    a.emit('game:input', { i: partner });
    for (const [s, [x, y]] of pos) {
      if (s === layout[0]) continue;
      a.emit('game:input', { i: x });
      a.emit('game:input', { i: y });
    }
    expect((await fin).outcome).toBe('complete');
    const o = await over;
    expect(o.winner).toBe('opponent');
    expect(o.reason).toBe('completed');
    expect((o.reveal as { layout: number[] }).layout).toEqual(layout);
  });
});

describe('sudoku (hidden race)', () => {
  it('a full wrong grid costs 30 s once; the right grid wins', async () => {
    const { a, b, startA, match } = await quickMatch(h, 'sudoku', 'easy');
    const { puzzle, solution } = generateSudoku('easy', match.seed);
    expect((startA.data as { puzzle: string }).puzzle).toBe(puzzle.join(''));
    expect(JSON.stringify(startA)).not.toContain(solution.join(''));
    const empties = puzzle.flatMap((v, i) => (v ? [] : [i]));
    const updates: SudokuUpdate[] = [];
    a.on('game:update', (u) => updates.push(u as SudokuUpdate));
    // Fill everything, the first empty cell wrongly.
    const wrong = (solution[empties[0]] % 9) + 1;
    a.emit('game:input', { i: empties[0], v: wrong });
    for (const i of empties.slice(1)) {
      a.emit('game:input', { i, v: solution[i] });
      await new Promise((r) => setTimeout(r, 55)); // stay under the action rate limit
    }
    // Changing a cell to another wrong value while still full: no extra penalty.
    a.emit('game:input', { i: empties[0], v: (wrong % 9) + 1 === solution[empties[0]] ? (wrong % 9) + 2 : (wrong % 9) + 1 });
    await new Promise((r) => setTimeout(r, 150));
    expect(updates).toEqual([{ wrong: true, penaltyMs: 30000 }]);
    const over = once(b, 'match:over');
    a.emit('game:input', { i: empties[0], v: solution[empties[0]] });
    const o = await over;
    expect(o.winner).toBe('opponent');
    expect(o.opponent.timeMs).toBeGreaterThanOrEqual(30000);
    expect(o.opponent.label).toBe('Solved (+30s)');
  });

  it('ignores writes to clue cells and bad values', async () => {
    const { a, match } = await quickMatch(h, 'sudoku', 'easy');
    const { puzzle } = generateSudoku('easy', match.seed);
    const clue = puzzle.findIndex((v) => v > 0);
    a.emit('game:input', { i: clue, v: (puzzle[clue] % 9) + 1 });
    a.emit('game:input', { i: 5, v: 12 });
    a.emit('game:input', { i: 'x', v: 1 });
    await new Promise((r) => setTimeout(r, 100));
    expect(match.session.result(0).score).toBe(puzzle.filter(Boolean).length);
  });
});
