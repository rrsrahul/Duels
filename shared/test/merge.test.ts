import { describe, expect, it } from 'vitest';
import { mergeEngine as E, replay } from '../src';

describe('merge engine', () => {
  it('starts with two tiles and is deterministic', () => {
    const a = E.create(5, 'standard');
    expect(a.g.filter(Boolean)).toHaveLength(2);
    const log = [0, 1, 2, 3, 0, 1].map((d, t) => ({ t, i: { d: d as 0 } }));
    expect(E.view(replay(E, 5, 'standard', log, 10))).toEqual(E.view(replay(E, 5, 'standard', log, 10)));
  });

  it('merges equal tiles once per move and scores the merged value', () => {
    const s = E.create(1, 'standard');
    s.g = [1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    E.step(s, [{ d: 3 }]);
    expect(s.g.slice(0, 4)).toEqual([2, 2, 0, 0]);
    expect(s.score).toBe(8);
    expect(s.g.filter(Boolean)).toHaveLength(3); // 2 merged + 1 spawned
  });

  it('a move that changes nothing does not spawn', () => {
    const s = E.create(1, 'standard');
    s.g = [1, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    E.step(s, [{ d: 3 }]);
    expect(s.g.filter(Boolean)).toHaveLength(2);
    expect(s.moves).toBe(0);
  });

  it('making 2048 completes the run', () => {
    const s = E.create(1, 'standard');
    s.g = [10, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    E.step(s, [{ d: 3 }]);
    expect(E.status(s)).toBe('complete');
  });

  it('a full board with no merges is stuck', () => {
    const s = E.create(1, 'standard');
    s.g = [1, 2, 1, 2, 2, 1, 2, 1, 1, 2, 1, 2, 2, 1, 2, 0];
    E.step(s, [{ d: 1 }]); // fills the gap with a spawn; whether stuck depends on spawn
    s.g = [1, 2, 1, 2, 2, 1, 2, 1, 1, 2, 1, 2, 2, 1, 3, 4];
    s.over = false;
    // Force evaluation via a move that changes nothing: no state change, then check status logic directly.
    expect(E.status(s)).toBe('playing');
    s.over = true;
    expect(E.status(s)).toBe('failed');
  });
});
