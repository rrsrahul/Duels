import { bricksEngine, connect4Rules, tictactoeRules, glideEngine, mergeEngine, runnerEngine, slideEngine, snakeEngine, stackfallEngine } from '@duels/shared';
import { liveSession } from './liveRace';
import { minesweeperSession } from './minesweeper';
import { pairsSession } from './pairs';
import { sudokuSession } from './sudoku';
import { turnSession } from './turnDuel';
import type { SessionRegistry } from './types';

export const SESSIONS: SessionRegistry = {
  minesweeper: minesweeperSession,
  snake: liveSession(snakeEngine),
  stackfall: liveSession(stackfallEngine),
  merge: liveSession(mergeEngine),
  pairs: pairsSession,
  slide: liveSession(slideEngine),
  sudoku: sudokuSession,
  bricks: liveSession(bricksEngine),
  glide: liveSession(glideEngine),
  runner: liveSession(runnerEngine),
  connect4: turnSession(connect4Rules),
  tictactoe: turnSession(tictactoeRules),
};
