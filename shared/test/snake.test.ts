import { describe, expect, it } from 'vitest';
import { replay, snakeEngine as E, type TimedInput } from '../src';

const run = (seed: number, log: TimedInput[], ticks: number) => replay(E, seed, 'standard', log as never, ticks);

describe('snake engine', () => {
  it('is deterministic for the same seed and inputs', () => {
    const log = [
      { t: 3, i: { d: 2 } },
      { t: 6, i: { d: 3 } },
      { t: 9, i: { d: 0 } },
    ];
    const a = run(7, log, 40);
    const b = run(7, log, 40);
    expect(E.view(a)).toEqual(E.view(b));
  });

  it('moves right by default and dies on the wall', () => {
    const s = E.create(1, 'standard');
    const head0 = s.body[0];
    E.step(s, []);
    expect(s.body[0]).toBe(head0 + 1);
    for (let i = 0; i < 30 && s.alive; i++) E.step(s, []);
    expect(s.alive).toBe(false);
    expect(E.status(s)).toBe('failed');
  });

  it('ignores reversing into itself', () => {
    const s = E.create(1, 'standard');
    E.step(s, [{ d: 3 }]); // left while moving right -> ignored
    expect(s.dir).toBe(1);
    expect(s.alive).toBe(true);
  });

  it('buffers quick double turns', () => {
    const s = E.create(1, 'standard');
    E.step(s, [{ d: 0 }, { d: 3 }]); // up then left: a U-turn over two ticks
    expect(s.dir).toBe(0);
    E.step(s, []);
    expect(s.dir).toBe(3);
  });

  it('eats food, grows and scores', () => {
    const s = E.create(3, 'standard');
    // Teleport food directly in front of the head.
    s.food = s.body[0] + 1;
    const len = s.body.length;
    E.step(s, []);
    expect(s.score).toBe(1);
    E.step(s, []);
    expect(s.body.length).toBe(len + 1);
    expect(s.food).not.toBe(-1);
    expect(s.body).not.toContain(s.food);
  });

  it('two players with the same seed get the same food sequence', () => {
    const a = E.create(99, 'standard');
    const b = E.create(99, 'standard');
    expect(a.food).toBe(b.food);
  });

  it('dies running into its own body', () => {
    const s = E.create(1, 'standard');
    s.body = [205, 204, 203, 202, 201]; // long snake heading right
    s.food = 0;
    E.step(s, [{ d: 2 }]);
    E.step(s, [{ d: 3 }]);
    E.step(s, [{ d: 0 }]); // back into the body
    expect(s.alive).toBe(false);
  });

  it('validates inputs', () => {
    expect(E.isInput({ d: 2 })).toBe(true);
    expect(E.isInput({ d: 4 })).toBe(false);
    expect(E.isInput(null)).toBe(false);
  });
});
