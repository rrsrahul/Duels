import { decideScoreRace } from '../../platform/decide';
import type { LiveEngine } from '../../platform/live';
import { mulberry32 } from '../../rng';

/**
 * Brick breaker. Only + - * / and comparisons on doubles (IEEE-754 is exact and
 * identical everywhere for these), no trig, so client and server agree tick for tick.
 */
export type BricksInput = { m: -1 | 0 | 1 } | { x: number };

export const BR = { W: 300, H: 400, COLS: 10, ROWS: 6, BW: 28, BH: 12, GAP: 2, TOP: 44, PW: 54, PH: 8, PY: 372, BALL: 6 } as const;
const PSPEED = 7;
const LAUNCH_TICKS = 45;

export interface BricksState {
  hp: number[];
  px: number;
  move: -1 | 0 | 1;
  target: number | null;
  bx: number;
  by: number;
  vx: number;
  vy: number;
  held: number;
  lives: number;
  level: number;
  score: number;
  rng: () => number;
}

export interface BricksView {
  hp: string;
  px: number;
  bx: number;
  by: number;
  lives: number;
  level: number;
  held: boolean;
  alive: boolean;
}

const brickX = (c: number) => BR.GAP + c * (BR.BW + BR.GAP) + 0;
const brickY = (r: number) => BR.TOP + r * (BR.BH + BR.GAP);

function wall(s: BricksState) {
  s.hp = [];
  for (let r = 0; r < BR.ROWS; r++) for (let c = 0; c < BR.COLS; c++) s.hp.push(s.rng() < 0.12 + s.level * 0.05 ? 2 : 1);
}

function attach(s: BricksState) {
  s.held = LAUNCH_TICKS;
  s.bx = s.px;
  s.by = BR.PY - BR.BALL;
  s.vx = 0;
  s.vy = 0;
}

const ballSpeed = (s: BricksState) => 4 + s.level * 0.5;

function hitBrick(s: BricksState, x: number, y: number): boolean {
  const h = BR.BALL / 2;
  for (let r = 0; r < BR.ROWS; r++) {
    const y0 = brickY(r);
    if (y + h <= y0 || y - h >= y0 + BR.BH) continue;
    for (let c = 0; c < BR.COLS; c++) {
      const i = r * BR.COLS + c;
      if (!s.hp[i]) continue;
      const x0 = brickX(c);
      if (x + h <= x0 || x - h >= x0 + BR.BW) continue;
      s.hp[i]--;
      s.score += s.hp[i] ? 5 : (BR.ROWS - r) * 10;
      return true;
    }
  }
  return false;
}

export const bricksEngine: LiveEngine<BricksState, BricksInput, BricksView> = {
  hz: 60,
  durationMs: 120_000,
  create(seed) {
    const s = { hp: [], px: BR.W / 2, move: 0, target: null, bx: 0, by: 0, vx: 0, vy: 0, held: 0, lives: 3, level: 0, score: 0, rng: mulberry32(seed ^ 0xb21c) } as BricksState;
    wall(s);
    attach(s);
    return s;
  },
  isInput(x): x is BricksInput {
    const o = x as Record<string, unknown> | null;
    if (!o || typeof o !== 'object') return false;
    if ('m' in o) return o.m === -1 || o.m === 0 || o.m === 1;
    return Number.isInteger(o.x) && (o.x as number) >= 0 && (o.x as number) <= BR.W;
  },
  step(s, inputs) {
    if (s.lives <= 0) return;
    for (const i of inputs) {
      if ('m' in i) {
        s.move = i.m;
        s.target = null;
      } else s.target = i.x;
    }
    // Paddle
    const half = BR.PW / 2;
    if (s.target !== null) {
      const d = s.target - s.px;
      s.px += d > PSPEED ? PSPEED : d < -PSPEED ? -PSPEED : d;
    } else s.px += s.move * PSPEED;
    s.px = Math.max(half, Math.min(BR.W - half, s.px));

    if (s.held > 0) {
      s.bx = s.px;
      if (--s.held === 0) {
        const sp = ballSpeed(s);
        s.vx = (s.rng() < 0.5 ? -1 : 1) * sp * 0.5;
        s.vy = -sp;
      }
      return;
    }
    const h = BR.BALL / 2;
    // X axis
    s.bx += s.vx;
    if (s.bx - h < 0) {
      s.bx = h;
      s.vx = -s.vx;
    } else if (s.bx + h > BR.W) {
      s.bx = BR.W - h;
      s.vx = -s.vx;
    } else if (hitBrick(s, s.bx, s.by)) {
      s.bx -= s.vx;
      s.vx = -s.vx;
    }
    // Y axis
    s.by += s.vy;
    if (s.by - h < 0) {
      s.by = h;
      s.vy = -s.vy;
    } else if (hitBrick(s, s.bx, s.by)) {
      s.by -= s.vy;
      s.vy = -s.vy;
    } else if (s.vy > 0 && s.by + h >= BR.PY && s.by + h <= BR.PY + BR.PH + s.vy && s.bx >= s.px - half - h && s.bx <= s.px + half + h) {
      // Paddle: angle from where it hit, no trig needed.
      const off = (s.bx - s.px) / half; // -1..1
      const sp = ballSpeed(s);
      s.vx = Math.max(-1, Math.min(1, off)) * sp;
      s.vy = -sp;
      s.by = BR.PY - h;
    } else if (s.by - h > BR.H) {
      s.lives--;
      if (s.lives > 0) attach(s);
      return;
    }
    if (s.hp.every((v) => v === 0)) {
      s.level++;
      s.score += 200;
      wall(s);
      attach(s);
    }
  },
  status: (s) => (s.lives > 0 ? 'playing' : 'failed'),
  score: (s) => s.score,
  view: (s) => ({ hp: s.hp.join(''), px: s.px, bx: s.bx, by: s.by, lives: s.lives, level: s.level, held: s.held > 0, alive: s.lives > 0 }),
  label: (s, o) => (o === 'failed' ? `Out of balls · ${s.score}` : `${s.score} pts`),
  decide: decideScoreRace,
};

export const bricksLayout = { brickX, brickY };
