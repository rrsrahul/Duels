import type { GameId } from '@duels/shared';
import { lazy } from 'react';
import type { ClientGame } from './types';

/** Lazy-loaded per game so the lobby stays small. */
export const CLIENT_GAMES: Partial<Record<GameId, ClientGame>> = {
  minesweeper: { View: lazy(() => import('./minesweeper/View')) },
  snake: { View: lazy(() => import('./snake/View')) },
  stackfall: { View: lazy(() => import('./stackfall/View')) },
  merge: { View: lazy(() => import('./merge/View')) },
  pairs: { View: lazy(() => import('./pairs/View')) },
  slide: { View: lazy(() => import('./slide/View')) },
  sudoku: { View: lazy(() => import('./sudoku/View')) },
  bricks: { View: lazy(() => import('./bricks/View')) },
  glide: { View: lazy(() => import('./glide/View')) },
  runner: { View: lazy(() => import('./runner/View')) },
  connect4: { View: lazy(() => import('./turn/Connect4View')) },
  tictactoe: { View: lazy(() => import('./turn/TicTacToeView')) },
};
