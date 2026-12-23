import { DIFFICULTIES, generateBoard, idx, type MsInfo, type MsStart, type MsUpdate, type MsReveal } from '@duels/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { harness, once, quickMatch, type Harness } from './helpers';

let h: Harness;
beforeEach(async () => {
  h = await harness();
});
afterEach(() => h.close());

const msMatch = async () => {
  const r = await quickMatch(h, 'minesweeper', 'beginner');
  const board = generateBoard(DIFFICULTIES.beginner, r.match.seed);
  return { ...r, board };
};

describe('platform + minesweeper', () => {
  it('pairs two quick-match players on the same board with the same start area', async () => {
    const { found, startA, startB, board } = await msMatch();
    expect(found.game).toBe('minesweeper');
    expect(found.opponent.name).toBe('Bob');
    expect((found.info as MsInfo).width).toBe(8);
    expect((found.info as MsInfo).height).toBe(8);
    const ra = (startA.data as MsStart).revealed;
    expect(ra.length).toBeGreaterThan(0);
    expect(ra).toEqual((startB.data as MsStart).revealed);
    expect(JSON.stringify(found)).not.toContain('mines":[');
    for (const c of ra) expect(board.mines[idx(board, c.x, c.y)]).toBe(0);
  });

  it('rejects unknown or unavailable games', async () => {
    const a = h.client();
    await once(a, 'session');
    const err = once(a, 'error:msg');
    a.emit('queue:join', { game: 'nope', variant: 'x' } as any);
    expect((await err).code).toBe('bad_request');
    const err2 = once(a, 'error:msg');
    a.emit('queue:join', { game: 'minesweeper', variant: 'giant' } as any);
    expect((await err2).code).toBe('bad_request');
  });

  it('clearing the board wins; the opponent sees the notice and the result', async () => {
    const { a, b, board, startA } = await msMatch();
    const notice = once(b, 'opponent:finished');
    const overA = once(a, 'match:over');
    const overB = once(b, 'match:over');
    const open = new Set((startA.data as MsStart).revealed.map((c) => idx(board, c.x, c.y)));
    for (let y = 0; y < board.height; y++)
      for (let x = 0; x < board.width; x++) {
        const i = idx(board, x, y);
        if (board.mines[i] || open.has(i)) continue;
        const u = once(a, 'game:update');
        a.emit('game:input', { action: 'reveal', x, y });
        for (const c of ((await u) as MsUpdate).revealed) open.add(idx(board, c.x, c.y));
      }
    const [n, oa, ob] = await Promise.all([notice, overA, overB]);
    expect(n.outcome).toBe('complete');
    expect(oa.winner).toBe('you');
    expect(ob.winner).toBe('opponent');
    expect(oa.reason).toBe('completed');
    expect((oa.reveal as MsReveal).mines).toHaveLength(10);
  });

  it('hitting a mine leaks no board info and lets the opponent clinch', async () => {
    const { a, b, board, startB } = await msMatch();
    const mine = board.mines.findIndex((v) => v === 1);
    const upd = once(a, 'game:update');
    a.emit('game:input', { action: 'reveal', x: mine % board.width, y: Math.floor(mine / board.width) });
    const u = (await upd) as MsUpdate & { mines?: unknown };
    expect(u.status).toBe('exploded');
    expect(u.mines).toBeUndefined();
    const over = once(b, 'match:over');
    const open = new Set((startB.data as MsStart).revealed.map((c) => idx(board, c.x, c.y)));
    const safe = [...board.mines.keys()].find((i) => !board.mines[i] && !open.has(i))!;
    b.emit('game:input', { action: 'reveal', x: safe % board.width, y: Math.floor(safe / board.width) });
    const o = await over;
    expect(o.winner).toBe('you');
    expect(o.reason).toBe('clinched');
  });

  it('private room: create, join with code, play', async () => {
    const host = h.client();
    const guest = h.client();
    await Promise.all([once(host, 'session'), once(guest, 'session')]);
    const res = await new Promise<any>((r) => host.emit('room:create', { game: 'minesweeper', variant: 'expert' }, r));
    expect(res.ok).toBe(true);
    expect(res.code).toMatch(/^[A-Z0-9]{5}$/);
    const bad = await new Promise<any>((r) => guest.emit('room:join', { code: 'ZZZZZ' }, r));
    expect(bad.ok).toBe(false);
    const found = once(host, 'match:found');
    const ok = await new Promise<any>((r) => guest.emit('room:join', { code: res.code.toLowerCase() }, r));
    expect(ok.ok).toBe(true);
    const f = await found;
    expect(f.game).toBe('minesweeper');
    expect((f.info as MsInfo).width).toBe(30);
  });

  it('disconnect beyond the grace period forfeits; reconnect inside it resumes', async () => {
    const { a, b, match } = await msMatch();
    const token = (h.gs.players as any).byId.get(match.seats[1].player.id).token;
    const lost = once(a, 'opponent:connection');
    b.disconnect();
    expect((await lost).connected).toBe(false);
    const b2 = h.client({ token });
    const resume = await once(b2, 'match:resume');
    expect(resume.phase).toBe('playing');
    expect(resume.match.game).toBe('minesweeper');
    expect((resume.data as MsStart).revealed.length).toBeGreaterThan(0);
    const over = once(a, 'match:over');
    b2.disconnect();
    const o = await over;
    expect(o.winner).toBe('you');
    expect(o.reason).toBe('disconnect');
  });

  it('rematch starts a new match when both ask; leaving blocks it', async () => {
    const first = await msMatch();
    const overA = once(first.a, 'match:over');
    first.a.emit('match:leave');
    expect((await overA).reason).toBe('forfeit');
    const st = once(first.b, 'rematch:status');
    first.b.emit('rematch:request');
    expect((await st).opponentLeft).toBe(true);
    first.b.emit('match:leave');

    const { a: c, b: d, match, board } = await msMatch();
    const mine = board.mines.findIndex((v) => v === 1);
    const pos = { action: 'reveal', x: mine % board.width, y: Math.floor(mine / board.width) };
    const over = once(d, 'match:over');
    c.emit('game:input', pos);
    d.emit('game:input', pos);
    expect((await over).reason).toBe('failed');
    const found = once(c, 'match:found');
    c.emit('rematch:request');
    d.emit('rematch:request');
    const f = await found;
    expect(f.matchId).not.toBe(match.id);
    expect(f.game).toBe('minesweeper');
  });

  it('rate-limits input spam', async () => {
    const { a } = await msMatch();
    const err = once(a, 'error:msg');
    for (let i = 0; i < 80; i++) a.emit('game:input', { action: 'reveal', x: 0, y: 0 });
    expect((await err).code).toBe('rate_limited');
  });

  it('ignores malformed input without crashing', async () => {
    const { a, b } = await msMatch();
    a.emit('game:input', { action: 'reveal', x: -1, y: 'x' });
    a.emit('game:input', null);
    // Still alive: a valid forfeit round-trips.
    const over = once(b, 'match:over');
    a.emit('match:leave');
    expect((await over).winner).toBe('you');
  });
});
