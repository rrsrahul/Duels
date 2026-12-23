import { decideScoreRace } from '../../platform/decide';
import type { LiveEngine } from '../../platform/live';
import { mulberry32 } from '../../rng';

export interface RunnerInput {
  j: 1;
}

export const RN = { W: 480, H: 200, GROUND: 170, X: 56, PW: 22, PH: 30 } as const;
const GRAVITY = 0.62;
const JUMP = -10.2;
/** Obstacle shapes [w, h]. */
const SHAPES: [number, number][] = [
  [16, 26],
  [20, 40],
  [42, 24],
  [28, 34],
];

export interface RunnerState {
  /** top of the runner */
  y: number;
  vy: number;
  alive: boolean;
  /** [x, w, h] */
  obs: [number, number, number][];
  untilNext: number;
  dist: number;
  t: number;
  rng: () => number;
}

export interface RunnerView {
  y: number;
  obs: [number, number, number][];
  dist: number;
  t: number;
  alive: boolean;
  grounded: boolean;
}

const speed = (t: number) => 5 + t / 1500;
const floorY = RN.GROUND - RN.PH;

export const runnerEngine: LiveEngine<RunnerState, RunnerInput, RunnerView> = {
  hz: 60,
  durationMs: 120_000,
  create(seed) {
    return { y: floorY, vy: 0, alive: true, obs: [], untilNext: 600, dist: 0, t: 0, rng: mulberry32(seed ^ 0x2e11) };
  },
  isInput: (x): x is RunnerInput => (x as RunnerInput | null)?.j === 1,
  step(s, inputs) {
    if (!s.alive) return;
    const v = speed(s.t);
    s.t++;
    if (inputs.length && s.y >= floorY) s.vy = JUMP;
    s.vy += GRAVITY;
    s.y += s.vy;
    if (s.y >= floorY) {
      s.y = floorY;
      s.vy = 0;
    }
    s.dist += v;
    s.untilNext -= v;
    if (s.untilNext <= 0) {
      const [w, h] = SHAPES[Math.floor(s.rng() * SHAPES.length)];
      s.obs.push([RN.W, w, h]);
      // Gaps grow with speed so every gap stays jumpable.
      s.untilNext = 170 + v * 22 + Math.floor(s.rng() * 220);
    }
    for (const o of s.obs) {
      o[0] -= v;
      const [x, w, h] = o;
      // A little forgiveness on the hitbox.
      if (RN.X + RN.PW - 4 > x && RN.X + 4 < x + w && s.y + RN.PH - 3 > RN.GROUND - h) s.alive = false;
    }
    if (s.obs.length && s.obs[0][0] + s.obs[0][1] < -10) s.obs.shift();
  },
  status: (s) => (s.alive ? 'playing' : 'failed'),
  score: (s) => Math.floor(s.dist / 10),
  view: (s) => ({ y: s.y, obs: s.obs.map((o) => [...o] as [number, number, number]), dist: Math.floor(s.dist / 10), t: s.t, alive: s.alive, grounded: s.y >= floorY }),
  label: (s, o) => (o === 'failed' ? `Tripped at ${Math.floor(s.dist / 10)} m` : `${Math.floor(s.dist / 10)} m`),
  decide: decideScoreRace,
};
