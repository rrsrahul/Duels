import { decideScoreRace } from '../../platform/decide';
import type { LiveEngine } from '../../platform/live';
import { mulberry32 } from '../../rng';

/** 0 up, 1 right, 2 down, 3 left */
export type Dir = 0 | 1 | 2 | 3;
export interface SnakeInput {
  d: Dir;
}

export interface SnakeState {
  w: number;
  h: number;
  /** Cell indices, head first. */
  body: number[];
  dir: Dir;
  /** Buffered turns (so quick double-turns aren't lost between ticks). */
  turns: Dir[];
  food: number;
  foodRng: () => number;
  grow: number;
  score: number;
  alive: boolean;
}

export interface SnakeView {
  w: number;
  h: number;
  body: number[];
  food: number;
  alive: boolean;
}

const W = 20;
const H = 20;
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

/**
 * Food comes from its own seeded stream: both players see the same sequence of
 * candidate cells, skipping any that their own snake currently covers.
 */
function placeFood(s: SnakeState): number {
  const occupied = new Set(s.body);
  if (occupied.size >= s.w * s.h) return -1;
  for (;;) {
    const c = Math.floor(s.foodRng() * s.w * s.h);
    if (!occupied.has(c)) return c;
  }
}

export const snakeEngine: LiveEngine<SnakeState, SnakeInput, SnakeView> = {
  hz: 10,
  durationMs: 120_000,

  create(seed) {
    const cy = Math.floor(H / 2);
    const s: SnakeState = {
      w: W,
      h: H,
      body: [cy * W + 5, cy * W + 4, cy * W + 3],
      dir: 1,
      turns: [],
      food: -1,
      foodRng: mulberry32(seed ^ 0x5eed),
      grow: 0,
      score: 0,
      alive: true,
    };
    s.food = placeFood(s);
    return s;
  },

  isInput(x): x is SnakeInput {
    const d = (x as SnakeInput | null)?.d;
    return d === 0 || d === 1 || d === 2 || d === 3;
  },

  step(s, inputs) {
    if (!s.alive) return;
    for (const i of inputs) if (s.turns.length < 3) s.turns.push(i.d);
    // Take the first buffered turn that is neither a reversal nor a no-op.
    while (s.turns.length) {
      const d = s.turns.shift()!;
      if (d !== s.dir && (d + 2) % 4 !== s.dir) {
        s.dir = d;
        break;
      }
    }
    const head = s.body[0];
    const x = (head % s.w) + DX[s.dir];
    const y = Math.floor(head / s.w) + DY[s.dir];
    if (x < 0 || y < 0 || x >= s.w || y >= s.h) {
      s.alive = false;
      return;
    }
    const next = y * s.w + x;
    const eats = next === s.food;
    // The tail moves away this tick unless we're growing, so it's safe to enter.
    const tailMoves = s.grow === 0 && !eats;
    const hitsBody = s.body.some((c, k) => c === next && !(tailMoves && k === s.body.length - 1));
    if (hitsBody) {
      s.alive = false;
      return;
    }
    s.body.unshift(next);
    if (eats) {
      s.score++;
      s.grow += 1;
      s.food = placeFood(s);
    }
    if (s.grow > 0) s.grow--;
    else s.body.pop();
  },

  status: (s) => (s.alive ? (s.food === -1 ? 'complete' : 'playing') : 'failed'),
  score: (s) => s.score,
  view: (s) => ({ w: s.w, h: s.h, body: s.body.slice(), food: s.food, alive: s.alive }),
  label: (s, outcome) => (outcome === 'failed' ? 'Crashed' : outcome === 'timeup' ? 'Time up' : outcome === 'complete' ? 'Filled the board' : `${s.score} food`),
  decide: decideScoreRace,
};
