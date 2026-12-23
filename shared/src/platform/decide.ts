import type { Decision, DuelResult } from './types';

const done = (r: DuelResult) => r.outcome !== 'playing';
const pick = (c: number): 'a' | 'b' | 'draw' => (c < 0 ? 'a' : c > 0 ? 'b' : 'draw');

/** -1 if a ranks higher, 1 if b ranks higher, 0 if equal. Lower is better for `lowerBetter`. */
function cmp(x: number, y: number, lowerBetter = false): -1 | 0 | 1 {
  if (x === y) return 0;
  return (lowerBetter ? x < y : x > y) ? -1 : 1;
}

/**
 * Goal race (Minesweeper, Pairs, Slide, Sudoku): first to complete wins.
 *  - both complete (same moment) -> faster
 *  - both failed -> higher score, tie -> faster
 *  - one failed, the other still playing with a higher score -> clinched
 */
export function decideGoalRace(a: DuelResult, b: DuelResult): Decision {
  if (a.outcome === 'complete' || b.outcome === 'complete') {
    if (a.outcome === 'complete' && b.outcome === 'complete') {
      return { decided: true, winner: pick(cmp(a.timeMs, b.timeMs, true)), reason: 'completed' };
    }
    return { decided: true, winner: a.outcome === 'complete' ? 'a' : 'b', reason: 'completed' };
  }
  if (done(a) && done(b)) {
    const c = cmp(a.score, b.score) || cmp(a.timeMs, b.timeMs, true);
    return { decided: true, winner: pick(c), reason: 'failed' };
  }
  if (done(a) && b.score > a.score) return { decided: true, winner: 'b', reason: 'clinched' };
  if (done(b) && a.score > b.score) return { decided: true, winner: 'a', reason: 'clinched' };
  return { decided: false };
}

/**
 * Score race (Snake, Stackfall, Merge, Bricks, Glide, Runner).
 *  - reaching the goal ('complete', e.g. the 2048 tile) wins outright
 *  - once both runs are over: higher score, tie -> survived longer, tie -> draw
 *  - a survivor already ahead of a finished opponent has clinched (scores never drop)
 */
export function decideScoreRace(a: DuelResult, b: DuelResult): Decision {
  if (a.outcome === 'complete' || b.outcome === 'complete') {
    if (a.outcome === 'complete' && b.outcome === 'complete') {
      return { decided: true, winner: pick(cmp(a.timeMs, b.timeMs, true)), reason: 'completed' };
    }
    return { decided: true, winner: a.outcome === 'complete' ? 'a' : 'b', reason: 'completed' };
  }
  if (done(a) && done(b)) {
    const c = cmp(a.score, b.score) || cmp(a.timeMs, b.timeMs);
    return { decided: true, winner: pick(c), reason: 'score' };
  }
  if (done(a) && b.score > a.score) return { decided: true, winner: 'b', reason: 'clinched' };
  if (done(b) && a.score > b.score) return { decided: true, winner: 'a', reason: 'clinched' };
  return { decided: false };
}
