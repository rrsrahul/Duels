import { replay, snakeEngine, type LiveOpponentView, type LiveStart, type SnakeView, type TimedInput } from '@duels/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { harness, once, quickMatch, type C, type Harness } from './helpers';

let h: Harness;
beforeEach(async () => {
  h = await harness();
});
afterEach(() => h.close());

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const nextView = (c: C, pred: (v: LiveOpponentView<SnakeView>) => boolean) =>
  new Promise<LiveOpponentView<SnakeView>>((res) => {
    const fn = (v: unknown) => {
      if (pred(v as LiveOpponentView<SnakeView>)) {
        c.off('opponent:view', fn);
        res(v as LiveOpponentView<SnakeView>);
      }
    };
    c.on('opponent:view', fn);
  });

describe('live race (snake)', () => {
  it('server replays client inputs; the opponent sees the verified view', async () => {
    const { a, b, startA, startB } = await quickMatch(h, 'snake', 'standard');
    const st = startA.data as LiveStart;
    expect(st.seed).toBe((startB.data as LiveStart).seed);
    await sleep(1300); // ~13 ticks of server time
    const log: TimedInput[] = [
      { t: 2, i: { d: 2 } },
      { t: 5, i: { d: 1 } },
    ];
    const seen = nextView(b, (v) => v.tick === 10);
    a.emit('game:input', { upTo: 10, inputs: log });
    const v = await seen;
    const local = replay(snakeEngine, st.seed, 'standard', log as never, 10);
    expect(v.view).toEqual(snakeEngine.view(local));
  });

  it('clamps a client claiming to be far in the future', async () => {
    const { a, b } = await quickMatch(h, 'snake', 'standard');
    const seen = nextView(b, (v) => v.tick > 0);
    a.emit('game:input', { upTo: 1000, inputs: [] });
    const v = await seen;
    expect(v.tick).toBeLessThanOrEqual(15); // elapsed (~0) + 1 s slack at 10 Hz
  });

  it('a crash notifies the opponent; the survivor wins once ahead or both done', async () => {
    const { a, b } = await quickMatch(h, 'snake', 'standard');
    await sleep(1600);
    // Head starts at x=5 moving right on a 20-wide board: turn up and hit the top wall in ~11 ticks.
    const fin = once(b, 'opponent:finished');
    a.emit('game:input', { upTo: 15, inputs: [{ t: 0, i: { d: 0 } }] });
    const r = await fin;
    expect(r.outcome).toBe('failed');
    expect(r.label).toBe('Crashed');
    // B also crashes, later (longer survival wins the 0-0 tie).
    await sleep(500);
    const over = once(b, 'match:over');
    b.emit('game:input', { upTo: 20, inputs: [{ t: 4, i: { d: 0 } }] });
    const o = await over;
    expect(o.winner).toBe('you');
    expect(o.reason).toBe('score');
    expect(o.you.timeMs).toBeGreaterThan(o.opponent.timeMs);
  });

  it('drops malformed batches and bad inputs', async () => {
    const { a, b } = await quickMatch(h, 'snake', 'standard');
    await sleep(600);
    a.emit('game:input', { upTo: 'x', inputs: [] });
    a.emit('game:input', { upTo: 3, inputs: [{ t: 1, i: { d: 9 } }, { t: 'z', i: { d: 1 } }] });
    const v = await nextView(b, (x) => x.tick >= 3);
    // Bad inputs ignored: the snake just went straight right.
    expect(v.view.body[0]).toBe(snakeEngine.view(replay(snakeEngine, 0, 'standard', [], 0)).body[0] + v.tick);
  });

  it('resumes a live game after reconnect with the input log', async () => {
    const { a, match } = await quickMatch(h, 'snake', 'standard');
    await sleep(500);
    a.emit('game:input', { upTo: 4, inputs: [{ t: 1, i: { d: 2 } }] });
    await sleep(100);
    const token = (h.gs.players as any).byId.get(match.seats[0].player.id).token;
    a.disconnect();
    await sleep(50);
    const a2 = h.client({ token });
    const resume = await once(a2, 'match:resume');
    const data = resume.data as { inputs: TimedInput[]; simTick: number };
    expect(data.inputs).toEqual([{ t: 1, i: { d: 2 } }]);
    expect(data.simTick).toBeGreaterThanOrEqual(4);
  });
});
