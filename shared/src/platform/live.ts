import type { Decision, DuelResult, Outcome } from './types';

/**
 * A deterministic, fixed-tick game engine shared by client and server.
 * Rules for implementers: no Math.random / Date / transcendental Math functions;
 * use the seeded RNG and integer (or fixed-point) arithmetic so every JS engine
 * produces bit-identical results.
 */
export interface LiveEngine<S = unknown, I = unknown, V = unknown> {
  hz: number;
  durationMs: number;
  create(seed: number, variant: string): S;
  /** Advance exactly one tick, applying the inputs stamped with this tick. */
  step(s: S, inputs: readonly I[]): void;
  isInput(x: unknown): x is I;
  /** 'playing' | 'complete' | 'failed' ('timeup' is applied by the runner). */
  status(s: S): Exclude<Outcome, 'timeup'>;
  score(s: S): number;
  /** Compact JSON snapshot used to draw a player's screen (yours and the opponent's). */
  view(s: S): V;
  /** Result label, e.g. "Crashed". */
  label(s: S, outcome: Outcome): string;
  decide(a: DuelResult, b: DuelResult): Decision;
}

export interface TimedInput<I = unknown> {
  /** Tick at which the input is applied. */
  t: number;
  i: I;
}

/** Client -> server for live games. */
export interface LiveInputBatch<I = unknown> {
  /** The client has simulated up to (and excluding) this tick; all inputs before it are included. */
  upTo: number;
  inputs: TimedInput<I>[];
}

/** game:start data for live games. */
export interface LiveStart {
  seed: number;
  variant: string;
}

/** match:resume data for live games: replay these inputs from the seed to catch up. */
export interface LiveResume extends LiveStart {
  inputs: TimedInput[];
  simTick: number;
}

/** opponent:view data for live games. */
export interface LiveOpponentView<V = unknown> {
  tick: number;
  score: number;
  outcome: Outcome;
  view: V;
}

export const ticksFor = (ms: number, hz: number) => Math.floor((ms * hz) / 1000);

/** Run a whole input log from a seed (tests, server replay, client resume). */
export function replay<S, I>(engine: LiveEngine<S, I>, seed: number, variant: string, log: TimedInput<I>[], toTick: number): S {
  const s = engine.create(seed, variant);
  let k = 0;
  for (let t = 0; t < toTick && engine.status(s) === 'playing'; t++) {
    const now: I[] = [];
    while (k < log.length && log[k].t === t) now.push(log[k++].i);
    while (k < log.length && log[k].t < t) k++;
    engine.step(s, now);
  }
  return s;
}
