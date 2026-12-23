import { describe, expect, it } from 'vitest';
import { decideGoalRace, decideScoreRace, type DuelResult, type Outcome } from '../src';

const r = (outcome: Outcome, score: number, timeMs: number): DuelResult => ({ outcome, score, timeMs, label: '' });

describe('decideGoalRace (Minesweeper, Pairs, Slide, Sudoku)', () => {
  it('is open while both are playing', () => {
    expect(decideGoalRace(r('playing', 10, 0), r('playing', 50, 0))).toEqual({ decided: false });
  });
  it('first to complete wins even if the other is still playing or ahead', () => {
    expect(decideGoalRace(r('complete', 71, 30000), r('playing', 70, 30000))).toMatchObject({ winner: 'a', reason: 'completed' });
    expect(decideGoalRace(r('failed', 70, 1000), r('complete', 71, 99999))).toMatchObject({ winner: 'b', reason: 'completed' });
  });
  it('both complete: faster wins', () => {
    expect(decideGoalRace(r('complete', 71, 2000), r('complete', 71, 1000))).toMatchObject({ winner: 'b' });
  });
  it('both failed: more score wins, then faster, else draw', () => {
    expect(decideGoalRace(r('failed', 40, 5000), r('failed', 20, 1000))).toMatchObject({ winner: 'a', reason: 'failed' });
    expect(decideGoalRace(r('failed', 20, 5000), r('failed', 20, 3000))).toMatchObject({ winner: 'b' });
    expect(decideGoalRace(r('failed', 20, 3000), r('failed', 20, 3000))).toMatchObject({ winner: 'draw' });
  });
  it('survivor clinches once ahead of a failed opponent, not before', () => {
    expect(decideGoalRace(r('failed', 30, 1000), r('playing', 30, 0))).toEqual({ decided: false });
    expect(decideGoalRace(r('failed', 30, 1000), r('playing', 31, 0))).toMatchObject({ winner: 'b', reason: 'clinched' });
    expect(decideGoalRace(r('playing', 31, 0), r('failed', 30, 1000))).toMatchObject({ winner: 'a', reason: 'clinched' });
  });
});

describe('decideScoreRace (Snake, Stackfall, Merge, arcade)', () => {
  it('is open while both are playing', () => {
    expect(decideScoreRace(r('playing', 9, 0), r('playing', 2, 0))).toEqual({ decided: false });
  });
  it('reaching the goal wins outright', () => {
    expect(decideScoreRace(r('playing', 99999, 0), r('complete', 10, 5000))).toMatchObject({ winner: 'b', reason: 'completed' });
  });
  it('time up for both: higher score wins, tie -> longer survival', () => {
    expect(decideScoreRace(r('timeup', 12, 120000), r('timeup', 15, 120000))).toMatchObject({ winner: 'b', reason: 'score' });
    expect(decideScoreRace(r('failed', 12, 60000), r('failed', 12, 70000))).toMatchObject({ winner: 'b', reason: 'score' });
    expect(decideScoreRace(r('timeup', 12, 120000), r('timeup', 12, 120000))).toMatchObject({ winner: 'draw' });
  });
  it('crashed early with a lower score does not lose until passed', () => {
    expect(decideScoreRace(r('failed', 8, 30000), r('playing', 8, 0))).toEqual({ decided: false });
    expect(decideScoreRace(r('failed', 8, 30000), r('playing', 9, 0))).toMatchObject({ winner: 'b', reason: 'clinched' });
  });
  it('a crashed leader keeps the win once the other also ends lower', () => {
    expect(decideScoreRace(r('failed', 20, 30000), r('timeup', 12, 120000))).toMatchObject({ winner: 'a', reason: 'score' });
  });
});
