import {
  ticksFor,
  type DuelResult,
  type LiveEngine,
  type LiveOpponentView,
  type LiveResume,
  type LiveStart,
  type Outcome,
  type Seat,
  type TimedInput,
} from '@duels/shared';
import type { GameSession, SessionFactory } from './types';

/** How far a client may run ahead of the server clock (absorbs clock skew). */
const AHEAD_SLACK_MS = 1000;
/** How far a client may lag before the server simulates forward without it. */
const MAX_LAG_MS = 3000;
const MAX_INPUTS_PER_BATCH = 64;
const VIEW_INTERVAL_MS = 100;

interface Runner<S> {
  s: S;
  /** Next tick to simulate. */
  tick: number;
  /** Inputs already applied, kept for resume replays. */
  log: TimedInput[];
  /** Accepted inputs at or after `tick`, sorted. */
  pending: TimedInput[];
  /** Client says it has simulated up to here. */
  clientUpTo: number;
  outcome: Outcome;
  endTick: number | null;
  lastViewTick: number;
}

/**
 * Server side of every live race. The client simulates locally; the server
 * replays the same deterministic engine on the client's inputs, so the server
 * copy is the score of record. It also streams each player's view to the other.
 */
export function liveSession<S, I, V>(engine: LiveEngine<S, I, V>): SessionFactory {
  return (variant, seed, ctx): GameSession => {
    const durationTicks = ticksFor(engine.durationMs, engine.hz);
    const runners: Runner<S>[] = [];
    let timer: NodeJS.Timeout | undefined;

    const elapsedTicks = () => ticksFor(ctx.now() - ctx.startedAt(), engine.hz);

    const finish = (seat: Seat, r: Runner<S>, outcome: Outcome) => {
      if (r.outcome !== 'playing') return;
      r.outcome = outcome;
      r.endTick = r.tick;
      sendView(seat, true);
      ctx.finished(seat);
    };

    const advance = (seat: Seat, force: boolean) => {
      const r = runners[seat];
      if (!r || r.outcome !== 'playing') return;
      const before = engine.score(r.s);
      let target = Math.min(r.clientUpTo, durationTicks);
      if (force) target = Math.max(target, Math.min(durationTicks, elapsedTicks() - ticksFor(MAX_LAG_MS, engine.hz)));
      while (r.tick < target && engine.status(r.s) === 'playing') {
        const now: I[] = [];
        while (r.pending.length && r.pending[0].t === r.tick) {
          const ti = r.pending.shift()!;
          r.log.push(ti);
          now.push(ti.i as I);
        }
        engine.step(r.s, now);
        r.tick++;
      }
      const st = engine.status(r.s);
      if (st !== 'playing') finish(seat, r, st);
      else if (r.tick >= durationTicks) finish(seat, r, 'timeup');
      else if (engine.score(r.s) !== before) ctx.changed();
    };

    const sendView = (seat: Seat, forceSend = false) => {
      const r = runners[seat];
      if (!r || (!forceSend && r.lastViewTick === r.tick)) return;
      r.lastViewTick = r.tick;
      const v: LiveOpponentView<V> = { tick: r.tick, score: engine.score(r.s), outcome: r.outcome, view: engine.view(r.s) };
      ctx.sendOpponentView((1 - seat) as Seat, v);
    };

    const resumeData = (seat: Seat): LiveResume => {
      const r = runners[seat];
      return { seed, variant, inputs: [...r.log, ...r.pending], simTick: r.tick };
    };

    const result = (seat: Seat): DuelResult => {
      const r = runners[seat];
      if (!r) return { outcome: 'playing', score: 0, timeMs: 0, label: 'Ready' };
      const ticks = r.endTick ?? r.tick;
      return {
        outcome: r.outcome,
        score: engine.score(r.s),
        timeMs: Math.round((ticks * 1000) / engine.hz),
        label: engine.label(r.s, r.outcome),
      };
    };

    return {
      info: () => ({ hz: engine.hz, durationMs: engine.durationMs }),

      start() {
        for (const seat of [0, 1] as Seat[]) {
          runners[seat] = {
            s: engine.create(seed, variant),
            tick: 0,
            log: [],
            pending: [],
            clientUpTo: 0,
            outcome: 'playing',
            endTick: null,
            lastViewTick: -1,
          };
          ctx.sendStart(seat, { seed, variant } satisfies LiveStart);
        }
        timer = setInterval(() => {
          for (const seat of [0, 1] as Seat[]) {
            advance(seat, true);
            sendView(seat);
          }
        }, VIEW_INTERVAL_MS);
      },

      input(seat, data) {
        const r = runners[seat];
        if (!r || r.outcome !== 'playing') return;
        const b = data as { upTo?: unknown; inputs?: unknown };
        if (!b || typeof b !== 'object' || !Number.isInteger(b.upTo) || !Array.isArray(b.inputs)) return;
        if (b.inputs.length > MAX_INPUTS_PER_BATCH) return;
        const maxTick = Math.min(durationTicks, elapsedTicks() + ticksFor(AHEAD_SLACK_MS, engine.hz));
        const upTo = Math.min(b.upTo as number, maxTick);
        let stale = false;
        let last = r.pending.length ? r.pending[r.pending.length - 1].t : -1;
        for (const raw of b.inputs as unknown[]) {
          const ti = raw as TimedInput;
          if (!ti || !Number.isInteger(ti.t) || !engine.isInput(ti.i)) continue;
          if (ti.t < r.tick) {
            stale = true; // server already simulated past this (client lagged too long)
            continue;
          }
          if (ti.t >= upTo || ti.t < last) continue; // future or out of order: drop
          r.pending.push({ t: ti.t, i: ti.i });
          last = ti.t;
        }
        r.clientUpTo = Math.max(r.clientUpTo, upTo);
        advance(seat, false);
        // Tell the client to rebuild from the server's copy if we had to drop its inputs.
        if (stale) ctx.sendUpdate(seat, { resync: resumeData(seat) });
      },

      result,
      decide: () => engine.decide(result(0), result(1)),
      resume: (seat) => (runners[seat] ? resumeData(seat) : undefined),
      reveal: () => undefined,

      forfeit(seat) {
        const r = runners[seat];
        if (r && r.outcome === 'playing') {
          r.outcome = 'failed';
          r.endTick = r.tick;
        }
      },

      dispose() {
        if (timer) clearInterval(timer);
        timer = undefined;
      },
    };
  };
}
