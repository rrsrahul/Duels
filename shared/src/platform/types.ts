export type GameId =
  | 'minesweeper'
  | 'snake'
  | 'stackfall'
  | 'merge'
  | 'pairs'
  | 'slide'
  | 'sudoku'
  | 'bricks'
  | 'glide'
  | 'runner'
  | 'connect4'
  | 'tictactoe';

export type GameGroup = 'action' | 'puzzle' | 'arcade' | 'turn';

/**
 * hidden: same puzzle, secret state stays on the server, opponent sees only your result.
 * live:   same seed, deterministic engine; you simulate locally, the server replays your
 *         inputs as the score of record and streams your view to the opponent.
 * turn:   one shared board on the server, players alternate moves.
 */
export type GameMode = 'hidden' | 'live' | 'turn';

export type Seat = 0 | 1;

export interface VariantMeta {
  id: string;
  label: string;
  detail: string;
}

export interface GameMeta {
  id: GameId;
  name: string;
  icon: string;
  tagline: string;
  group: GameGroup;
  mode: GameMode;
  variants: VariantMeta[];
  /** One line on how a duel is won. */
  rule: string;
  /** Controls hint shown in the lobby and in-game. */
  controls: string;
  available: boolean;
}

/**
 * Uniform per-player result for every game.
 *  playing  - still going
 *  complete - reached the goal (cleared, solved, made the target tile, won the board)
 *  failed   - run ended badly (hit a mine, crashed, topped out)
 *  timeup   - the race clock ran out while still alive
 */
export type Outcome = 'playing' | 'complete' | 'failed' | 'timeup';

export interface DuelResult {
  outcome: Outcome;
  score: number;
  /** Server-measured ms from start to the end of this player's run (or now). */
  timeMs: number;
  /** Short human label, e.g. "Cleared", "Hit a mine", "Crashed". */
  label: string;
}

export type Winner = 'you' | 'opponent' | 'draw';

export type OverReason =
  | 'completed' // someone reached the goal first
  | 'failed' // both runs failed; compared by score
  | 'clinched' // the survivor passed a finished opponent's score
  | 'score' // both runs over (time up or crashed); compared by score
  | 'line' // turn game: someone won on the board
  | 'board-full' // turn game: draw
  | 'disconnect'
  | 'forfeit'
  | 'timeout'
  | 'move-time';

export type Decision = { decided: false } | { decided: true; winner: 'a' | 'b' | 'draw'; reason: OverReason };
