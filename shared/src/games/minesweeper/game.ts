import { idx, inBounds, neighbors, type Board } from './board';

export interface Cell {
  x: number;
  y: number;
  /** Adjacent mine count, 0-8. */
  n: number;
}

export type PlayerStatus = 'playing' | 'cleared' | 'exploded';

export interface PlayerGame {
  revealed: Uint8Array;
  revealedCount: number;
  status: PlayerStatus;
  hit?: { x: number; y: number };
}

export interface ActionResult {
  /** Newly revealed safe cells (never contains mines). */
  revealed: Cell[];
  status: PlayerStatus;
  hit?: { x: number; y: number };
  /** False if the action was a no-op or invalid. */
  changed: boolean;
}

export const safeCellCount = (b: Board) => b.width * b.height - b.mineCount;

export function createPlayerGame(b: Board): PlayerGame {
  return { revealed: new Uint8Array(b.width * b.height), revealedCount: 0, status: 'playing' };
}

export function isCleared(b: Board, g: PlayerGame): boolean {
  return g.revealedCount === safeCellCount(b);
}

/** Iterative flood fill from (x,y). Assumes (x,y) is a safe, unrevealed cell. */
function flood(b: Board, g: PlayerGame, x: number, y: number, out: Cell[]): void {
  const stack: [number, number][] = [[x, y]];
  while (stack.length) {
    const [cx, cy] = stack.pop()!;
    const i = idx(b, cx, cy);
    if (g.revealed[i] || b.mines[i]) continue;
    g.revealed[i] = 1;
    g.revealedCount++;
    const n = b.adjacent[i];
    out.push({ x: cx, y: cy, n });
    if (n === 0) {
      for (const [nx, ny] of neighbors(b, cx, cy)) {
        if (!g.revealed[idx(b, nx, ny)]) stack.push([nx, ny]);
      }
    }
  }
}

function finish(b: Board, g: PlayerGame, revealed: Cell[]): ActionResult {
  if (g.status === 'playing' && isCleared(b, g)) g.status = 'cleared';
  return { revealed, status: g.status, hit: g.hit, changed: revealed.length > 0 || g.status !== 'playing' };
}

const noop = (g: PlayerGame): ActionResult => ({ revealed: [], status: g.status, hit: g.hit, changed: false });

/** Reveal a single cell (with flood fill on zeros). Mutates `g`. */
export function reveal(b: Board, g: PlayerGame, x: number, y: number): ActionResult {
  if (g.status !== 'playing' || !inBounds(b, x, y)) return noop(g);
  const i = idx(b, x, y);
  if (g.revealed[i]) return noop(g);
  if (b.mines[i]) {
    g.status = 'exploded';
    g.hit = { x, y };
    return { revealed: [], status: g.status, hit: g.hit, changed: true };
  }
  const out: Cell[] = [];
  flood(b, g, x, y, out);
  return finish(b, g, out);
}

/**
 * Chord on a revealed number: if the client's flagged neighbours match the
 * number, reveal every other unrevealed neighbour. A wrong flag means a mine
 * gets revealed and the player explodes, as in classic Minesweeper.
 */
export function chord(
  b: Board,
  g: PlayerGame,
  x: number,
  y: number,
  flags: ReadonlyArray<{ x: number; y: number }>,
): ActionResult {
  if (g.status !== 'playing' || !inBounds(b, x, y)) return noop(g);
  const i = idx(b, x, y);
  if (!g.revealed[i] || b.adjacent[i] === 0) return noop(g);

  const ns = neighbors(b, x, y);
  const flagged = new Set<number>();
  for (const f of flags) {
    if (!inBounds(b, f.x, f.y)) continue;
    if (Math.max(Math.abs(f.x - x), Math.abs(f.y - y)) !== 1) continue;
    const fi = idx(b, f.x, f.y);
    if (g.revealed[fi]) continue;
    flagged.add(fi);
  }
  if (flagged.size !== b.adjacent[i]) return noop(g);

  const out: Cell[] = [];
  for (const [nx, ny] of ns) {
    const ni = idx(b, nx, ny);
    if (flagged.has(ni) || g.revealed[ni]) continue;
    if (b.mines[ni]) {
      g.status = 'exploded';
      g.hit = { x: nx, y: ny };
      return { revealed: out, status: g.status, hit: g.hit, changed: true };
    }
    flood(b, g, nx, ny, out);
  }
  return finish(b, g, out);
}

/** All revealed cells for a player (used for reconnect snapshots). */
export function revealedCells(b: Board, g: PlayerGame): Cell[] {
  const out: Cell[] = [];
  for (let i = 0; i < g.revealed.length; i++) {
    if (g.revealed[i]) out.push({ x: i % b.width, y: Math.floor(i / b.width), n: b.adjacent[i] });
  }
  return out;
}
