import {
  DIFFICULTIES,
  chord,
  createPlayerGame,
  decideGoalRace,
  generateBoard,
  isDifficulty,
  minePositions,
  parseMsInput,
  reveal,
  revealedCells,
  type Board,
  type DuelResult,
  type MsInfo,
  type MsResume,
  type MsReveal,
  type MsStart,
  type MsUpdate,
  type PlayerGame,
  type Seat,
} from '@duels/shared';
import type { GameSession, SessionFactory } from './types';

export const minesweeperSession: SessionFactory = (variant, seed, ctx): GameSession => {
  const cfg = DIFFICULTIES[isDifficulty(variant) ? variant : 'beginner'];
  const board: Board = generateBoard(cfg, seed);
  const games: [PlayerGame, PlayerGame] = [createPlayerGame(board), createPlayerGame(board)];
  const finishedAt: [number | null, number | null] = [null, null];

  const result = (seat: Seat): DuelResult => {
    const g = games[seat];
    const end = finishedAt[seat] ?? ctx.now();
    const timeMs = ctx.startedAt() ? end - ctx.startedAt() : 0;
    if (g.status === 'cleared') return { outcome: 'complete', score: g.revealedCount, timeMs, label: 'Cleared' };
    if (g.status === 'exploded') return { outcome: 'failed', score: g.revealedCount, timeMs, label: 'Hit a mine' };
    return { outcome: 'playing', score: g.revealedCount, timeMs, label: `${g.revealedCount} cells` };
  };

  return {
    info: (): MsInfo => ({ width: cfg.width, height: cfg.height, mines: cfg.mines }),

    start() {
      for (const seat of [0, 1] as Seat[]) {
        const r = reveal(board, games[seat], board.start.x, board.start.y);
        ctx.sendStart(seat, { revealed: r.revealed } satisfies MsStart);
      }
    },

    input(seat, data) {
      const act = parseMsInput(data);
      const g = games[seat];
      if (!act || g.status !== 'playing' || finishedAt[seat] !== null) return;
      const r = act.action === 'reveal' ? reveal(board, g, act.x, act.y) : chord(board, g, act.x, act.y, act.flags);
      if (!r.changed) return;
      const finished = r.status !== 'playing';
      if (finished) finishedAt[seat] = ctx.now();
      ctx.sendUpdate(seat, { revealed: r.revealed, status: r.status, hit: r.hit, revealedCount: g.revealedCount } satisfies MsUpdate);
      if (finished) ctx.finished(seat);
      else ctx.changed();
    },

    result,
    decide: () => decideGoalRace(result(0), result(1)),

    resume: (seat): MsResume => ({
      revealed: revealedCells(board, games[seat]),
      status: games[seat].status,
      hit: games[seat].hit,
      revealedCount: games[seat].revealedCount,
    }),

    reveal: (): MsReveal => ({ mines: minePositions(board) }),

    forfeit(seat) {
      if (finishedAt[seat] === null) finishedAt[seat] = ctx.now();
    },

    dispose() {},
  };
};

