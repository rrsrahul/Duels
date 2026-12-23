import { describe, expect, it } from 'vitest';
import { BR, GL, bricksEngine as B, glideEngine as G, replay, runnerEngine as R } from '../src';

describe('glide', () => {
  it('falls by itself after 3 s without a flap', () => {
    const s = G.create(1, 'standard');
    for (let i = 0; i < 170; i++) G.step(s, []);
    const y = s.y;
    for (let i = 0; i < 400 && s.alive; i++) G.step(s, []);
    expect(s.y).toBeGreaterThan(y);
    expect(s.alive).toBe(false);
  });

  it('hovers until the first flap, then falls and crashes', () => {
    const s = G.create(1, 'standard');
    for (let i = 0; i < 100; i++) G.step(s, []); // still hovering (< 3 s)
    expect(s.alive).toBe(true);
    G.step(s, [{ f: 1 }]);
    for (let i = 0; i < 400 && s.alive; i++) G.step(s, []);
    expect(s.alive).toBe(false);
  });

  it('a bot that flaps toward the gap scores, deterministically', () => {
    const bot = (seed: number) => {
      const s = G.create(seed, 'standard');
      const log: { t: number; i: { f: 1 } }[] = [];
      for (let t = 0; t < 3000 && s.alive; t++) {
        const next = s.pipes.find((p) => p[0] + GL.PIPE_W > GL.X - GL.R);
        const target = next ? next[1] + 18 : GL.H / 2;
        const flap = t === 0 || (s.y > target && s.vy > 0);
        if (flap) log.push({ t, i: { f: 1 } });
        G.step(s, flap ? [{ f: 1 }] : []);
      }
      return { s, log };
    };
    const { s, log } = bot(7);
    expect(s.score).toBeGreaterThan(5);
    expect(G.view(replay(G, 7, 'standard', log, 3000))).toEqual(G.view(s));
  });
});

describe('runner', () => {
  it('crashes without jumping; jumping clears an obstacle', () => {
    const s = R.create(3, 'standard');
    for (let i = 0; i < 2000 && s.alive; i++) R.step(s, []);
    expect(s.alive).toBe(false);
    const score = R.score(s);
    // Jump bot
    const b = R.create(3, 'standard');
    for (let i = 0; i < 2000 && b.alive; i++) {
      const o = b.obs.find((x) => x[0] + x[1] > 50);
      R.step(b, o && o[0] - 56 < 40 + b.t / 150 ? [{ j: 1 }] : []);
    }
    expect(R.score(b)).toBeGreaterThan(score);
  });
});

describe('bricks', () => {
  it('launches, breaks bricks with a tracking paddle, deterministic replay', () => {
    const s = B.create(5, 'standard');
    const log: { t: number; i: { x: number } }[] = [];
    for (let t = 0; t < 3000 && s.lives > 0; t++) {
      const x = Math.round(Math.max(0, Math.min(BR.W, s.bx)));
      log.push({ t, i: { x } });
      B.step(s, [{ x }]);
    }
    expect(s.score).toBeGreaterThan(100);
    expect(B.view(replay(B, 5, 'standard', log, 3000))).toEqual(B.view(s));
  });

  it('loses a ball when it falls; three losses end the run', () => {
    const s = B.create(5, 'standard');
    for (let t = 0; t < 6000 && s.lives > 0; t++) B.step(s, [{ x: s.bx > BR.W / 2 ? 0 : BR.W }]);
    expect(s.lives).toBe(0);
    expect(B.status(s)).toBe('failed');
  });

  it('validates inputs', () => {
    expect(B.isInput({ m: 1 })).toBe(true);
    expect(B.isInput({ x: 150 })).toBe(true);
    expect(B.isInput({ x: 9999 })).toBe(false);
    expect(B.isInput({ m: 2 })).toBe(false);
  });
});
