import { replay, ticksFor, type LiveEngine, type LiveOpponentView, type LiveResume, type LiveStart, type TimedInput } from '@duels/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MatchClock } from '../components/MatchClock';
import type { MatchView } from '../store';
import { sendInput, useSocketEvent } from './hooks';

export type SwipeDir = 0 | 1 | 2 | 3; // up right down left

export interface LiveGameConfig<S, I, V> {
  engine: LiveEngine<S, I, V>;
  /** Draw a player's screen. Used for both your canvas and the opponent's. */
  render(ctx: CanvasRenderingContext2D, view: V, w: number, h: number, mini: boolean): void;
  /** width / height */
  aspect: number;
  keys(e: KeyboardEvent): I | null;
  /** Optional: input on key release (for held-direction controls). */
  keyUp?(e: KeyboardEvent): I | null;
  swipe?(dir: SwipeDir): I | null;
  /** Tap at a fractional position (0..1) on your canvas. */
  tap?(fx: number, fy: number): I | null;
  /** Fires immediately on pointer down (one-button games). */
  press?(): I | null;
  /** Continuous horizontal pointer position (0..1) while pressed or hovering. */
  drag?(fx: number): I | null;
  scoreName?: string;
  /** Keys whose auto-repeat should send repeated inputs (default: none). */
  repeatKeys?: string[];
  /** Extra hint under the board. */
  hint?: ReactNode;
}

interface Sim<S> {
  s: S;
  tick: number;
  queued: unknown[];
  outbox: TimedInput[];
  lastSentUpTo: number;
  done: boolean;
}

function setupCanvas(c: HTMLCanvasElement, cssW: number, aspect: number) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssH = Math.round(cssW / aspect);
  c.style.width = `${cssW}px`;
  c.style.height = `${cssH}px`;
  if (c.width !== Math.round(cssW * dpr)) c.width = Math.round(cssW * dpr);
  if (c.height !== Math.round(cssH * dpr)) c.height = Math.round(cssH * dpr);
  const ctx = c.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w: cssW, h: cssH };
}

function useWidths(aspect: number) {
  const calc = () => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const wide = vw >= 768;
    // Keep your board fully on screen vertically too.
    const maxByH = (vh - (wide ? 260 : 330)) * aspect;
    const mine = Math.max(220, Math.min(wide ? 460 : vw - 24, maxByH));
    const opp = wide ? Math.min(240, mine * 0.55) : Math.min(130, (vw - 24) * 0.38);
    return { mine: Math.floor(mine), opp: Math.floor(opp), wide };
  };
  const [w, setW] = useState(calc);
  useEffect(() => {
    const on = () => setW(calc());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aspect]);
  return w;
}

export function LiveGame<S, I, V>({ m, cfg }: { m: MatchView; cfg: LiveGameConfig<S, I, V> }) {
  const { engine } = cfg;
  const durationTicks = ticksFor(engine.durationMs, engine.hz);
  const mineRef = useRef<HTMLCanvasElement>(null);
  const oppRef = useRef<HTMLCanvasElement>(null);
  const sim = useRef<Sim<S> | null>(null);
  const opp = useRef<LiveOpponentView<V> | null>(null);
  const mRef = useRef(m);
  mRef.current = m;
  const widths = useWidths(cfg.aspect);
  const widthsRef = useRef(widths);
  widthsRef.current = widths;
  const [hud, setHud] = useState({ score: 0, oppScore: 0, done: false, endMs: 0 });

  const build = (seed: number, variant: string, log: TimedInput[], toTick: number) => {
    const s = replay(engine, seed, variant, log as TimedInput<I>[], toTick);
    sim.current = { s, tick: toTick, queued: [], outbox: [], lastSentUpTo: toTick, done: engine.status(s) !== 'playing' || toTick >= durationTicks };
  };

  // New match: clear everything.
  useEffect(() => {
    sim.current = null;
    opp.current = null;
    setHud({ score: 0, oppScore: 0, done: false, endMs: 0 });
  }, [m.found.matchId]);

  useEffect(() => {
    if (!m.start || sim.current) return;
    const st = m.start as LiveStart;
    build(st.seed, st.variant, [], 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.start]);

  useEffect(() => {
    const r = m.resume?.data as LiveResume | undefined;
    if (r) build(r.seed, r.variant, r.inputs, r.simTick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.resume]);

  useSocketEvent('game:update', (u) => {
    const r = (u as { resync?: LiveResume }).resync;
    if (r) build(r.seed, r.variant, r.inputs, r.simTick);
  });

  useSocketEvent('opponent:view', (v) => {
    opp.current = v as LiveOpponentView<V>;
    drawOpp();
  });

  const drawOpp = () => {
    const c = oppRef.current;
    if (!c) return;
    const { ctx, w, h } = setupCanvas(c, widthsRef.current.opp, cfg.aspect);
    ctx.clearRect(0, 0, w, h);
    if (opp.current) cfg.render(ctx, opp.current.view, w, h, true);
    else {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);
    }
  };

  const flush = () => {
    const sm = sim.current;
    if (!sm || mRef.current.phase !== 'playing') return;
    if (sm.outbox.length === 0 && sm.tick === sm.lastSentUpTo) return;
    sendInput({ upTo: sm.tick, inputs: sm.outbox.splice(0) });
    sm.lastSentUpTo = sm.tick;
  };

  // Simulation + render loop.
  useEffect(() => {
    let raf = 0;
    let lastHud = '';
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const mm = mRef.current;
      const sm = sim.current;
      const c = mineRef.current;
      if (!c) return;
      const { ctx, w, h } = setupCanvas(c, widthsRef.current.mine, cfg.aspect);
      if (sm && dragLatest.current != null) {
        // Coalesce pointer moves: at most one drag input per frame.
        if (!sm.done && mm.phase === 'playing') sm.queued.push(dragLatest.current);
        dragLatest.current = null;
      }
      if (sm && mm.phase === 'playing' && mm.startedAt && !sm.done) {
        const target = Math.min(durationTicks, ticksFor(Date.now() + mm.clockOffset - mm.startedAt, engine.hz));
        let budget = 2000;
        while (sm.tick < target && budget-- > 0) {
          const inputs = sm.queued.splice(0) as I[];
          for (const i of inputs) sm.outbox.push({ t: sm.tick, i });
          engine.step(sm.s, inputs);
          sm.tick++;
          if (engine.status(sm.s) !== 'playing' || sm.tick >= durationTicks) {
            sm.done = true;
            flush();
            break;
          }
        }
      }
      ctx.clearRect(0, 0, w, h);
      if (sm) cfg.render(ctx, engine.view(sm.s), w, h, false);
      else {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, w, h);
      }
      const next = {
        score: sm ? engine.score(sm.s) : 0,
        oppScore: opp.current?.score ?? 0,
        done: sm?.done ?? false,
        endMs: sm ? Math.round((sm.tick * 1000) / engine.hz) : 0,
      };
      const key = `${next.score}|${next.oppScore}|${next.done}`;
      if (key !== lastHud) {
        lastHud = key;
        setHud(next);
      }
    };
    raf = requestAnimationFrame(frame);
    const sender = setInterval(flush, 100);
    drawOpp();
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(sender);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, cfg]);

  useEffect(drawOpp, [widths.opp]); // eslint-disable-line react-hooks/exhaustive-deps

  const dragLatest = useRef<I | null>(null);
  const push = (i: I | null | undefined) => {
    const sm = sim.current;
    if (i == null || !sm || sm.done || mRef.current.phase !== 'playing') return false;
    sm.queued.push(i);
    return true;
  };

  // Keyboard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat && !cfg.repeatKeys?.includes(e.key)) return;
      const i = cfg.keys(e);
      if (i != null && push(i)) e.preventDefault();
    };
    const onUp = (e: KeyboardEvent) => {
      const i = cfg.keyUp?.(e);
      if (i != null && push(i)) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg]);

  // Pointer: swipe / tap / drag.
  const start = useRef<{ x: number; y: number } | null>(null);
  const frac = (e: React.PointerEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return { fx: (e.clientX - r.left) / r.width, fy: (e.clientY - r.top) / r.height };
  };
  const onDown = (e: React.PointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY };
    if (cfg.drag) dragLatest.current = cfg.drag(frac(e).fx);
    if (cfg.press) {
      push(cfg.press());
      start.current = null;
    }
  };
  const onMove = (e: React.PointerEvent) => {
    if (cfg.drag && (start.current || e.pointerType === 'mouse')) dragLatest.current = cfg.drag(frac(e).fx);
  };
  const onUp = (e: React.PointerEvent) => {
    const s0 = start.current;
    start.current = null;
    if (!s0) return;
    const dx = e.clientX - s0.x;
    const dy = e.clientY - s0.y;
    if (cfg.swipe && Math.max(Math.abs(dx), Math.abs(dy)) > 24) {
      const dir: SwipeDir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
      push(cfg.swipe(dir));
    } else if (cfg.tap) {
      const { fx, fy } = frac(e);
      push(cfg.tap(fx, fy));
    }
  };

  const o = opp.current;
  const oppLabel = m.opponentFinished ? m.opponentFinished.label : o && o.outcome !== 'playing' ? 'Finished' : 'Live';

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div className="flex items-center gap-5 text-lg">
        <span className="font-semibold tabular-nums">
          {cfg.scoreName ?? 'Score'}: <span className="text-sky-300">{hud.score}</span>
        </span>
        <MatchClock m={m} limitMs={engine.durationMs} stoppedMs={hud.done ? hud.endMs : undefined} />
      </div>

      <div className={`flex items-start gap-4 ${widths.wide ? 'flex-row' : 'flex-col-reverse items-center'}`}>
        <div className="relative">
          <canvas
            ref={mineRef}
            className="block touch-none rounded-xl border border-slate-700/60 shadow-2xl"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={() => (start.current = null)}
            onContextMenu={(e) => e.preventDefault()}
          />
          {hud.done && m.phase === 'playing' && (
            <div className="absolute inset-x-0 top-1/3 mx-auto w-fit rounded-lg bg-slate-950/85 px-4 py-2 text-center text-sm">
              Run over: {hud.score}. Waiting for your opponent…
            </div>
          )}
        </div>
        <div className={`flex flex-col items-center gap-1 ${widths.wide ? '' : 'self-center'}`}>
          <div className="text-xs text-slate-400">
            <span className="font-semibold text-slate-200">{m.found.opponent.name}</span> · {hud.oppScore} · {oppLabel}
          </div>
          <canvas ref={oppRef} className="block rounded-lg border border-slate-800 opacity-90" />
        </div>
      </div>
      {cfg.hint && <div className="text-xs text-slate-500">{cfg.hint}</div>}
    </div>
  );
}
