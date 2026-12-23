import { decideScoreRace } from '../../platform/decide';
import type { LiveEngine } from '../../platform/live';
import { mulberry32 } from '../../rng';

export interface MergeInput {
  /** 0 up, 1 right, 2 down, 3 left */
  d: 0 | 1 | 2 | 3;
}

export interface MergeState {
  /** log2 of tile value, 0 = empty. 4x4, row-major. */
  g: number[];
  rng: () => number;
  score: number;
  moves: number;
  over: boolean;
  won: boolean;
}

export interface MergeView {
  g: number[];
  score: number;
  over: boolean;
  won: boolean;
}

const N = 4;
const GOAL = 11; // 2^11 = 2048

function spawn(s: MergeState) {
  const empty: number[] = [];
  for (let i = 0; i < 16; i++) if (!s.g[i]) empty.push(i);
  if (!empty.length) return;
  const c = empty[Math.floor(s.rng() * empty.length)];
  s.g[c] = s.rng() < 0.9 ? 1 : 2;
}

/** Index of cell `j` along line `i` when sliding toward direction d. */
function at(d: number, i: number, j: number): number {
  if (d === 3) return i * N + j; // left: row i, from left
  if (d === 1) return i * N + (N - 1 - j); // right
  if (d === 0) return j * N + i; // up: column i, from top
  return (N - 1 - j) * N + i; // down
}

function slide(s: MergeState, d: number): boolean {
  let moved = false;
  for (let i = 0; i < N; i++) {
    const line: number[] = [];
    for (let j = 0; j < N; j++) {
      const v = s.g[at(d, i, j)];
      if (v) line.push(v);
    }
    const out: number[] = [];
    for (let k = 0; k < line.length; k++) {
      if (k + 1 < line.length && line[k] === line[k + 1]) {
        const v = line[k] + 1;
        out.push(v);
        s.score += 2 ** v;
        if (v >= GOAL) s.won = true;
        k++;
      } else out.push(line[k]);
    }
    for (let j = 0; j < N; j++) {
      const idx = at(d, i, j);
      const v = out[j] ?? 0;
      if (s.g[idx] !== v) moved = true;
      s.g[idx] = v;
    }
  }
  return moved;
}

function canMove(s: MergeState): boolean {
  for (let i = 0; i < 16; i++) {
    if (!s.g[i]) return true;
    if (i % N < N - 1 && s.g[i] === s.g[i + 1]) return true;
    if (i < 12 && s.g[i] === s.g[i + N]) return true;
  }
  return false;
}

export const mergeEngine: LiveEngine<MergeState, MergeInput, MergeView> = {
  hz: 20,
  durationMs: 180_000,
  create(seed) {
    const s: MergeState = { g: new Array(16).fill(0), rng: mulberry32(seed ^ 0x2048), score: 0, moves: 0, over: false, won: false };
    spawn(s);
    spawn(s);
    return s;
  },
  isInput(x): x is MergeInput {
    const d = (x as MergeInput | null)?.d;
    return d === 0 || d === 1 || d === 2 || d === 3;
  },
  step(s, inputs) {
    for (const { d } of inputs) {
      if (s.over || s.won) return;
      if (slide(s, d)) {
        s.moves++;
        spawn(s);
        if (!canMove(s)) s.over = true;
      }
    }
  },
  status: (s) => (s.won ? 'complete' : s.over ? 'failed' : 'playing'),
  score: (s) => s.score,
  view: (s) => ({ g: s.g.slice(), score: s.score, over: s.over, won: s.won }),
  label: (s, o) => (o === 'complete' ? 'Made 2048' : o === 'failed' ? 'Stuck' : o === 'timeup' ? `Best ${2 ** Math.max(...s.g)}` : `Best ${2 ** Math.max(...s.g)}`),
  decide: decideScoreRace,
};
