import type { DuelResult, Seat, TurnInfo, TurnRules, TurnView } from '@duels/shared';
import type { GameSession, SessionFactory } from './types';

const ROUND_PAUSE_MS = 1800;

/**
 * One shared board on the server. Moves are checked here and broadcast to both
 * players. Running out of time on a move loses the round.
 */
export function turnSession<M>(rules: TurnRules<M>): SessionFactory {
  return (_variant, _seed, ctx): GameSession => {
    const n = rules.cols * rules.rows;
    const v: TurnView = { cells: new Array(n).fill(-1), toMove: 0, deadline: 0, wins: [0, 0], round: 1, last: -1 };
    let starter: Seat = 0;
    let moveTimer: NodeJS.Timeout | undefined;
    let pauseTimer: NodeJS.Timeout | undefined;
    let over = false;
    let endedAt: number | null = null;
    let lastReason: 'line' | 'move-time' | 'board-full' = 'line';

    const broadcast = () => {
      for (const seat of [0, 1] as Seat[]) ctx.sendUpdate(seat, v);
    };

    const armClock = () => {
      clearTimeout(moveTimer);
      v.deadline = ctx.now() + rules.moveMs;
      moveTimer = setTimeout(() => endRound((1 - v.toMove) as Seat, [], true), rules.moveMs);
    };

    const finishMatch = (winner: Seat | 'draw') => {
      over = true;
      endedAt = ctx.now();
      clearTimeout(moveTimer);
      clearTimeout(pauseTimer);
      ctx.end(winner, winner === 'draw' ? 'board-full' : lastReason);
    };

    function endRound(winner: Seat | 'draw', line: number[], timeout = false) {
      clearTimeout(moveTimer);
      v.deadline = 0;
      if (winner !== 'draw') v.wins[winner]++;
      lastReason = timeout ? 'move-time' : winner === 'draw' ? 'board-full' : 'line';
      v.roundEnd = { winner, line, timeout: timeout || undefined };
      broadcast();
      const [a, b] = v.wins;
      if (a >= rules.roundsToWin || b >= rules.roundsToWin) return finishMatch(a > b ? 0 : 1);
      if (v.round >= rules.maxRounds) return finishMatch(a === b ? 'draw' : a > b ? 0 : 1);
      pauseTimer = setTimeout(() => {
        if (over) return;
        v.round++;
        starter = (1 - starter) as Seat;
        v.cells = new Array(n).fill(-1);
        v.toMove = starter;
        v.last = -1;
        v.roundEnd = undefined;
        armClock();
        broadcast();
      }, ROUND_PAUSE_MS);
    }

    const result = (seat: Seat): DuelResult => {
      const timeMs = ctx.startedAt() ? (endedAt ?? ctx.now()) - ctx.startedAt() : 0;
      const won = v.wins[seat];
      const lost = v.wins[1 - seat];
      const outcome = !over ? 'playing' : won > lost ? 'complete' : won < lost ? 'failed' : 'timeup';
      const label =
        rules.roundsToWin > 1 ? `${won}–${lost} in rounds` : outcome === 'complete' ? (lastReason === 'move-time' ? 'Won on time' : 'Four in a row') : outcome === 'failed' ? 'Lost' : outcome === 'timeup' ? 'Draw' : 'Playing';
      return { outcome, score: won, timeMs, label };
    };

    return {
      info: (): TurnInfo => ({ cols: rules.cols, rows: rules.rows, moveMs: rules.moveMs, roundsToWin: rules.roundsToWin }),
      start() {
        armClock();
        for (const seat of [0, 1] as Seat[]) ctx.sendStart(seat, v);
      },
      input(seat, data) {
        if (over || v.roundEnd || seat !== v.toMove || !rules.isMove(data)) return;
        const i = rules.target(v.cells, data);
        if (i < 0) return;
        v.cells[i] = seat;
        v.last = i;
        const line = rules.winLine(v.cells, i, seat);
        if (line) return endRound(seat, line);
        if (v.cells.every((c) => c !== -1)) return endRound('draw', []);
        v.toMove = (1 - seat) as Seat;
        armClock();
        broadcast();
      },
      result,
      decide: () => ({ decided: false }),
      resume: () => v,
      reveal: () => undefined,
      forfeit() {
        over = true;
        endedAt ??= ctx.now();
        clearTimeout(moveTimer);
        clearTimeout(pauseTimer);
      },
      dispose() {
        clearTimeout(moveTimer);
        clearTimeout(pauseTimer);
      },
    };
  };
}
