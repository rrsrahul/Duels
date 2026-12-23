import { decideScoreRace } from '../../platform/decide';
import type { LiveEngine } from '../../platform/live';
import { mulberry32 } from '../../rng';

export type StackAction = 'L' | 'R' | 'CW' | 'CCW' | 'SD' | 'HD';
export interface StackInput {
  a: StackAction;
}

/** Seven four-square shapes, each as 4 rotation states of [x, y] cells in a 4x4 box. */
const SHAPES: [number, number][][][] = (() => {
  const base: [number, number][][] = [
    [[0, 1], [1, 1], [2, 1], [3, 1]], // bar
    [[0, 0], [0, 1], [1, 1], [2, 1]], // hook left
    [[2, 0], [0, 1], [1, 1], [2, 1]], // hook right
    [[1, 0], [2, 0], [1, 1], [2, 1]], // square
    [[1, 0], [2, 0], [0, 1], [1, 1]], // step right
    [[1, 0], [0, 1], [1, 1], [2, 1]], // tee
    [[0, 0], [1, 0], [1, 1], [2, 1]], // step left
  ];
  return base.map((cells, k) => {
    const size = k === 0 ? 4 : k === 3 ? 4 : 3;
    const rots: [number, number][][] = [cells];
    for (let r = 1; r < 4; r++) {
      const prev = rots[r - 1];
      rots.push(k === 3 ? prev : prev.map(([x, y]) => [size - 1 - y, x] as [number, number]));
    }
    return rots;
  });
})();

export interface Piece {
  k: number;
  r: number;
  x: number;
  y: number;
}

export interface StackState {
  w: number;
  h: number;
  /** 0 empty, 1..7 locked shape colour. */
  grid: Uint8Array;
  piece: Piece;
  queue: number[];
  rng: () => number;
  gravityCounter: number;
  lockCounter: number;
  lockResets: number;
  lines: number;
  score: number;
  alive: boolean;
}

export interface StackView {
  w: number;
  h: number;
  /** One char per cell: '0' empty, '1'..'7' shape colour. */
  grid: string;
  piece: Piece | null;
  ghostY: number;
  next: number;
  lines: number;
  level: number;
  alive: boolean;
}

const W = 10;
const H = 20;
const LOCK_TICKS = 15;
const MAX_LOCK_RESETS = 15;
const LINE_POINTS = [0, 100, 300, 500, 800];

export const shapeCells = (p: Piece) => SHAPES[p.k][p.r].map(([x, y]) => [p.x + x, p.y + y] as [number, number]);

function fits(s: StackState, p: Piece): boolean {
  for (const [x, y] of shapeCells(p)) {
    if (x < 0 || x >= s.w || y >= s.h) return false;
    if (y >= 0 && s.grid[y * s.w + x]) return false;
  }
  return true;
}

function refill(s: StackState) {
  while (s.queue.length < 7) {
    const bag = [0, 1, 2, 3, 4, 5, 6];
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(s.rng() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    s.queue.push(...bag);
  }
}

function spawn(s: StackState) {
  refill(s);
  const k = s.queue.shift()!;
  s.piece = { k, r: 0, x: 3, y: k === 0 ? -1 : 0 };
  s.gravityCounter = 0;
  s.lockCounter = 0;
  s.lockResets = 0;
  if (!fits(s, s.piece)) s.alive = false;
}

const level = (s: StackState) => Math.floor(s.lines / 10);
/** Ticks per row at 30 Hz: 1 row/s at level 0, faster every 10 lines. */
const gravityTicks = (s: StackState) => Math.max(2, 30 - level(s) * 3);

function lock(s: StackState) {
  for (const [x, y] of shapeCells(s.piece)) {
    if (y < 0) {
      s.alive = false;
      return;
    }
    s.grid[y * s.w + x] = s.piece.k + 1;
  }
  let cleared = 0;
  for (let y = s.h - 1; y >= 0; y--) {
    let full = true;
    for (let x = 0; x < s.w; x++) if (!s.grid[y * s.w + x]) full = false;
    if (full) {
      s.grid.copyWithin(s.w, 0, y * s.w);
      s.grid.fill(0, 0, s.w);
      cleared++;
      y++;
    }
  }
  if (cleared) {
    s.score += LINE_POINTS[cleared] * (level(s) + 1);
    s.lines += cleared;
  }
  spawn(s);
}

function tryMove(s: StackState, dx: number, dy: number, dr = 0): boolean {
  const r = (s.piece.r + dr + 4) % 4;
  const kicks = dr === 0 ? [0] : [0, -1, 1, -2, 2];
  for (const k of kicks) {
    const p = { ...s.piece, x: s.piece.x + dx + k, y: s.piece.y + dy, r };
    if (fits(s, p)) {
      s.piece = p;
      if (s.lockCounter > 0 && s.lockResets < MAX_LOCK_RESETS) {
        s.lockCounter = 0;
        s.lockResets++;
      }
      return true;
    }
  }
  return false;
}

function dropDistance(s: StackState): number {
  let d = 0;
  while (fits(s, { ...s.piece, y: s.piece.y + d + 1 })) d++;
  return d;
}

export const stackfallEngine: LiveEngine<StackState, StackInput, StackView> = {
  hz: 30,
  durationMs: 120_000,

  create(seed) {
    const s = {
      w: W,
      h: H,
      grid: new Uint8Array(W * H),
      piece: { k: 0, r: 0, x: 3, y: 0 },
      queue: [],
      rng: mulberry32(seed ^ 0x57ac),
      gravityCounter: 0,
      lockCounter: 0,
      lockResets: 0,
      lines: 0,
      score: 0,
      alive: true,
    } as StackState;
    spawn(s);
    return s;
  },

  isInput(x): x is StackInput {
    const a = (x as StackInput | null)?.a;
    return a === 'L' || a === 'R' || a === 'CW' || a === 'CCW' || a === 'SD' || a === 'HD';
  },

  step(s, inputs) {
    if (!s.alive) return;
    for (const { a } of inputs) {
      if (!s.alive) return;
      if (a === 'L') tryMove(s, -1, 0);
      else if (a === 'R') tryMove(s, 1, 0);
      else if (a === 'CW') tryMove(s, 0, 0, 1);
      else if (a === 'CCW') tryMove(s, 0, 0, -1);
      else if (a === 'SD') {
        if (tryMove(s, 0, 1)) {
          s.score += 1;
          s.gravityCounter = 0;
        }
      } else if (a === 'HD') {
        const d = dropDistance(s);
        s.piece = { ...s.piece, y: s.piece.y + d };
        s.score += 2 * d;
        lock(s);
      }
    }
    if (!s.alive) return;
    const grounded = !fits(s, { ...s.piece, y: s.piece.y + 1 });
    if (grounded) {
      if (++s.lockCounter >= LOCK_TICKS) lock(s);
    } else {
      s.lockCounter = 0;
      if (++s.gravityCounter >= gravityTicks(s)) {
        s.gravityCounter = 0;
        s.piece = { ...s.piece, y: s.piece.y + 1 };
      }
    }
  },

  status: (s) => (s.alive ? 'playing' : 'failed'),
  score: (s) => s.score,
  view: (s) => {
    let g = '';
    for (let i = 0; i < s.grid.length; i++) g += s.grid[i];
    return {
      w: s.w,
      h: s.h,
      grid: g,
      piece: s.alive ? { ...s.piece } : null,
      ghostY: s.alive ? s.piece.y + dropDistance(s) : 0,
      next: s.queue[0],
      lines: s.lines,
      level: level(s),
      alive: s.alive,
    };
  },
  label: (s, o) => (o === 'failed' ? 'Topped out' : o === 'timeup' ? `${s.lines} lines` : `${s.lines} lines`),
  decide: decideScoreRace,
};
