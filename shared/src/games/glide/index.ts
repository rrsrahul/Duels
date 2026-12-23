import { decideScoreRace } from '../../platform/decide';
import type { LiveEngine } from '../../platform/live';
import { mulberry32 } from '../../rng';

export interface GlideInput {
  f: 1;
}

export const GL = { W: 300, H: 400, GROUND: 380, X: 80, R: 9, PIPE_W: 46, GAP: 118, SPACING: 84, SPEED: 2 } as const;
const GRAVITY = 0.32;
const FLAP = -5.6;
const MAX_FALL = 8;
const HOVER_TICKS = 180;

export interface GlideState {
  y: number;
  vy: number;
  started: boolean;
  alive: boolean;
  /** [x, gapCenterY, passed(0/1)] */
  pipes: [number, number, number][];
  untilPipe: number;
  score: number;
  t: number;
  rng: () => number;
}

export interface GlideView {
  y: number;
  vy: number;
  pipes: [number, number][];
  score: number;
  alive: boolean;
  started: boolean;
  t: number;
}

export const glideEngine: LiveEngine<GlideState, GlideInput, GlideView> = {
  hz: 60,
  durationMs: 120_000,
  create(seed) {
    return { y: GL.H / 2 - 20, vy: 0, started: false, alive: true, pipes: [], untilPipe: 40, score: 0, t: 0, rng: mulberry32(seed ^ 0x611d) };
  },
  isInput: (x): x is GlideInput => (x as GlideInput | null)?.f === 1,
  step(s, inputs) {
    if (!s.alive) return;
    s.t++;
    if (inputs.length) {
      s.started = true;
      s.vy = FLAP;
    }
    if (!s.started && s.t >= HOVER_TICKS) s.started = true; // no idling to win a tie
    if (!s.started) return; // hover until the first flap
    s.vy = Math.min(MAX_FALL, s.vy + GRAVITY);
    s.y += s.vy;
    if (s.y < GL.R) {
      s.y = GL.R;
      s.vy = 0;
    }
    if (--s.untilPipe <= 0) {
      s.untilPipe = GL.SPACING;
      const margin = 50 + GL.GAP / 2;
      s.pipes.push([GL.W, Math.floor(margin + s.rng() * (GL.GROUND - 2 * margin)), 0]);
    }
    for (const p of s.pipes) {
      p[0] -= GL.SPEED;
      if (!p[2] && p[0] + GL.PIPE_W < GL.X - GL.R) {
        p[2] = 1;
        s.score++;
      }
      // Collision: bird box vs the two pipe boxes.
      if (GL.X + GL.R > p[0] && GL.X - GL.R < p[0] + GL.PIPE_W) {
        if (s.y - GL.R < p[1] - GL.GAP / 2 || s.y + GL.R > p[1] + GL.GAP / 2) s.alive = false;
      }
    }
    if (s.pipes.length && s.pipes[0][0] < -GL.PIPE_W) s.pipes.shift();
    if (s.y + GL.R >= GL.GROUND) {
      s.y = GL.GROUND - GL.R;
      s.alive = false;
    }
  },
  status: (s) => (s.alive ? 'playing' : 'failed'),
  score: (s) => s.score,
  view: (s) => ({ y: s.y, vy: s.vy, pipes: s.pipes.map(([x, g]) => [x, g] as [number, number]), score: s.score, alive: s.alive, started: s.started, t: s.t }),
  label: (s, o) => (o === 'failed' ? `Crashed · ${s.score} gaps` : `${s.score} gaps`),
  decide: decideScoreRace,
};
