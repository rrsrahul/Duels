import { connect4Rules, tictactoeRules, type Seat, type TurnView } from '@duels/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionCtx } from '../src/games/types';
import { turnSession } from '../src/games/turnDuel';
import { harness, once, quickMatch, type Harness } from './helpers';

function fakeCtx() {
  let now = 1000;
  const sent: { seat: Seat; v: TurnView }[] = [];
  const ended: { w: Seat | 'draw'; reason: string }[] = [];
  const ctx: SessionCtx = {
    now: () => now,
    startedAt: () => 1000,
    sendStart: () => {},
    sendUpdate: (seat, v) => sent.push({ seat, v: structuredClone(v as TurnView) }),
    sendOpponentView: () => {},
    finished: () => {},
    changed: () => {},
    end: (w, reason) => ended.push({ w, reason }),
  };
  return { ctx, sent, ended, tick: (ms: number) => ((now += ms), vi.advanceTimersByTime(ms)) };
}

describe('turn session (unit, fake timers)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('rejects out-of-turn and illegal moves; four in a column wins', () => {
    const f = fakeCtx();
    const s = turnSession(connect4Rules)('standard', 1, f.ctx);
    s.start();
    s.input(1, { c: 0 }); // not your turn
    s.input(0, { c: 9 }); // illegal
    expect(f.sent).toHaveLength(0);
    for (let k = 0; k < 3; k++) {
      s.input(0, { c: 0 });
      s.input(1, { c: 1 });
    }
    s.input(0, { c: 0 });
    expect(f.ended).toEqual([{ w: 0, reason: 'line' }]);
    expect(s.result(0).outcome).toBe('complete');
    expect(s.result(1).outcome).toBe('failed');
    s.input(1, { c: 1 }); // after the end: ignored
    expect(f.sent.at(-1)!.v.roundEnd?.line).toEqual([14, 21, 28, 35]); // column 0, bottom four rows
  });

  it('running out of time loses (four in a row)', () => {
    const f = fakeCtx();
    const s = turnSession(connect4Rules)('standard', 1, f.ctx);
    s.start();
    s.input(0, { c: 3 });
    f.tick(20_001);
    expect(f.ended).toEqual([{ w: 0, reason: 'move-time' }]);
  });

  it('tic-tac-toe: rounds alternate starters, first to two wins', () => {
    const f = fakeCtx();
    const s = turnSession(tictactoeRules)('standard', 1, f.ctx);
    s.start();
    // Round 1: seat 0 starts and wins on the top row.
    for (const [seat, i] of [[0, 0], [1, 3], [0, 1], [1, 4], [0, 2]] as [Seat, number][]) s.input(seat, { i });
    expect(f.sent.at(-1)!.v.wins).toEqual([1, 0]);
    s.input(1, { i: 8 }); // during the pause: ignored
    f.tick(1800);
    const r2 = f.sent.at(-1)!.v;
    expect(r2.round).toBe(2);
    expect(r2.toMove).toBe(1);
    expect(r2.cells.every((c) => c === -1)).toBe(true);
    // Round 2: seat 1 times out on the first move -> seat 0 takes the round and the match.
    f.tick(15_001);
    expect(f.ended).toEqual([{ w: 0, reason: 'move-time' }]);
    expect(s.result(0).label).toBe('2–0 in rounds');
  });
});

describe('turn duel over sockets', () => {
  let h: Harness;
  beforeEach(async () => {
    h = await harness();
  });
  afterEach(() => h.close());

  it('both players see each move; the winner is announced', async () => {
    const { a, b, startA, found } = await quickMatch(h, 'connect4', 'standard');
    expect((startA.data as TurnView).toMove).toBe(0);
    // Seat 0 moves first.
    const [p0, p1] = found.seat === 0 ? [a, b] : [b, a];
    const seen = once(p1, 'game:update');
    p0.emit('game:input', { c: 2 });
    const v = (await seen) as TurnView;
    expect(v.cells[37]).toBe(0);
    expect(v.toMove).toBe(1);
    const over = once(p0, 'match:over');
    p1.emit('game:input', { c: 4 });
    for (let k = 0; k < 2; k++) {
      await new Promise((r) => setTimeout(r, 20));
      p0.emit('game:input', { c: 2 });
      await new Promise((r) => setTimeout(r, 20));
      p1.emit('game:input', { c: 4 });
    }
    await new Promise((r) => setTimeout(r, 20));
    p0.emit('game:input', { c: 2 });
    const o = await over;
    expect(o.winner).toBe('you');
    expect(o.reason).toBe('line');
  });
});
