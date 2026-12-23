import type { Seat } from '../../platform/types';

/** Pure rules for a two-player, one-board, alternating-turn game. */
export interface TurnRules<M> {
  cols: number;
  rows: number;
  moveMs: number;
  /** Rounds needed to win the match (best of 2n-1). */
  roundsToWin: number;
  /** Stop after this many rounds even if nobody reached roundsToWin (draws). */
  maxRounds: number;
  isMove(x: unknown): x is M;
  /** Cell index this move fills, or -1 if illegal. */
  target(cells: number[], m: M): number;
  /** Winning line through `last` for `seat`, or null. */
  winLine(cells: number[], last: number, seat: Seat): number[] | null;
}

/** -1 empty, otherwise the seat that owns the cell. */
export type TurnCells = number[];

/** What both players see (sent with every change). */
export interface TurnView {
  cells: TurnCells;
  toMove: Seat;
  /** Server time when the current mover runs out of time (0 between rounds). */
  deadline: number;
  wins: [number, number];
  round: number;
  last: number;
  /** Set while a finished round is on show. */
  roundEnd?: { winner: Seat | 'draw'; line: number[]; timeout?: boolean };
}

export interface TurnInfo {
  cols: number;
  rows: number;
  moveMs: number;
  roundsToWin: number;
}

function lineFrom(cells: number[], cols: number, rows: number, last: number, seat: number, need: number): number[] | null {
  const x0 = last % cols;
  const y0 = Math.floor(last / cols);
  for (const [dx, dy] of [
    [1, 0],
    [0, 1],
    [1, 1],
    [1, -1],
  ]) {
    const line = [last];
    for (const s of [1, -1]) {
      let x = x0 + dx * s;
      let y = y0 + dy * s;
      while (x >= 0 && y >= 0 && x < cols && y < rows && cells[y * cols + x] === seat) {
        line.push(y * cols + x);
        x += dx * s;
        y += dy * s;
      }
    }
    if (line.length >= need) return line.sort((a, b) => a - b);
  }
  return null;
}

export interface ColumnMove {
  c: number;
}
export interface CellMove {
  i: number;
}

export const connect4Rules: TurnRules<ColumnMove> = {
  cols: 7,
  rows: 6,
  moveMs: 20_000,
  roundsToWin: 1,
  maxRounds: 1,
  isMove: (x): x is ColumnMove => Number.isInteger((x as ColumnMove | null)?.c) && (x as ColumnMove).c >= 0 && (x as ColumnMove).c < 7,
  target(cells, m) {
    for (let y = 5; y >= 0; y--) if (cells[y * 7 + m.c] === -1) return y * 7 + m.c;
    return -1;
  },
  winLine: (cells, last, seat) => lineFrom(cells, 7, 6, last, seat, 4),
};

export const tictactoeRules: TurnRules<CellMove> = {
  cols: 3,
  rows: 3,
  moveMs: 15_000,
  roundsToWin: 2,
  maxRounds: 5,
  isMove: (x): x is CellMove => Number.isInteger((x as CellMove | null)?.i) && (x as CellMove).i >= 0 && (x as CellMove).i < 9,
  target: (cells, m) => (cells[m.i] === -1 ? m.i : -1),
  winLine: (cells, last, seat) => lineFrom(cells, 3, 3, last, seat, 3),
};
