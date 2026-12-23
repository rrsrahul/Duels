import type { Cell, MsInfo, MsInput, MsResume, MsReveal, MsStart, MsUpdate, PlayerStatus, Point } from '@duels/shared';
import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import type { GameViewProps } from '../types';
import { sendInput, useSocketEvent } from '../../platform/hooks';
import { MatchClock } from '../../components/MatchClock';
import { Board, HIDDEN } from './Board';

interface S {
  cells: Int8Array;
  flags: Uint8Array;
  status: PlayerStatus;
  hit?: Point;
  revealedCount: number;
  /** Local time the run ended, for freezing the clock. */
  endedAt?: number;
}

type A =
  | { type: 'reset'; n: number }
  | { type: 'cells'; revealed: Cell[]; width: number }
  | { type: 'update'; u: MsUpdate; width: number }
  | { type: 'resume'; r: MsResume; width: number; endedAt?: number }
  | { type: 'flag'; i: number };

const empty = (n: number): S => ({ cells: new Int8Array(n).fill(HIDDEN), flags: new Uint8Array(n), status: 'playing', revealedCount: 0 });

function apply(s: S, cells: Cell[], width: number): S {
  if (!cells.length) return s;
  const c = new Int8Array(s.cells);
  const f = new Uint8Array(s.flags);
  for (const x of cells) {
    const i = x.y * width + x.x;
    c[i] = x.n;
    f[i] = 0;
  }
  return { ...s, cells: c, flags: f };
}

function reducer(s: S, a: A): S {
  switch (a.type) {
    case 'reset':
      return empty(a.n);
    case 'cells':
      return apply(s, a.revealed, a.width);
    case 'update': {
      const n = apply(s, a.u.revealed, a.width);
      return { ...n, status: a.u.status, hit: a.u.hit ?? s.hit, revealedCount: a.u.revealedCount, endedAt: a.u.status !== 'playing' ? Date.now() : s.endedAt };
    }
    case 'resume': {
      const keep = s.flags;
      const n = apply(empty(s.cells.length), a.r.revealed, a.width);
      for (let i = 0; i < keep.length; i++) if (keep[i] && n.cells[i] === HIDDEN) n.flags[i] = 1;
      return { ...n, status: a.r.status, hit: a.r.hit, revealedCount: a.r.revealedCount, endedAt: a.endedAt };
    }
    case 'flag': {
      if (s.status !== 'playing' || s.cells[a.i] !== HIDDEN) return s;
      const f = new Uint8Array(s.flags);
      f[a.i] = f[a.i] ? 0 : 1;
      return { ...s, flags: f };
    }
  }
}

export default function MinesweeperView({ m }: GameViewProps) {
  const info = m.found.info as MsInfo;
  const { width, height } = info;
  const [s, dispatch] = useReducer(reducer, width * height, empty);
  const [flagMode, setFlagMode] = useState(false);

  // New match -> fresh board.
  useEffect(() => dispatch({ type: 'reset', n: width * height }), [m.found.matchId, width, height]);
  useEffect(() => {
    if (m.start) dispatch({ type: 'cells', revealed: (m.start as MsStart).revealed, width });
  }, [m.start, width]);
  useEffect(() => {
    if (m.resume?.data) {
      const endedAt = m.resume.you.outcome !== 'playing' ? m.resume.at : undefined;
      dispatch({ type: 'resume', r: m.resume.data as MsResume, width, endedAt });
    }
  }, [m.resume, width]);
  useSocketEvent('game:update', (u) => dispatch({ type: 'update', u: u as MsUpdate, width }));

  const send = (i: MsInput) => sendInput(i);
  const onReveal = useCallback((x: number, y: number) => send({ action: 'reveal', x, y }), []);
  const onChord = useCallback((x: number, y: number, flags: Point[]) => send({ action: 'chord', x, y, flags }), []);
  const onFlag = useCallback((x: number, y: number) => dispatch({ type: 'flag', i: y * width + x }), [width]);

  const mines = useMemo(() => {
    const r = m.over?.reveal as MsReveal | undefined;
    return r ? new Set(r.mines.map((p) => p.y * width + p.x)) : undefined;
  }, [m.over, width]);

  let flagCount = 0;
  for (let i = 0; i < s.flags.length; i++) flagCount += s.flags[i];
  const interactive = m.phase === 'playing' && s.status === 'playing';
  const stoppedMs = m.over ? m.over.you.timeMs : s.status !== 'playing' && s.endedAt && m.startedAt ? s.endedAt + m.clockOffset - m.startedAt : undefined;

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div className="flex items-center gap-5 text-lg">
        <span className="font-mono tabular-nums" title="Mines minus flags">
          💣 {info.mines - flagCount}
        </span>
        <MatchClock m={m} stoppedMs={stoppedMs} />
      </div>

      {s.status !== 'playing' && m.phase !== 'over' && (
        <div className="animate-slide-in w-full max-w-3xl rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-center text-sm text-rose-200">
          💥 You hit a mine with {s.revealedCount} cells revealed.{' '}
          {m.opponentFinished ? 'Deciding the result…' : `Waiting for your opponent. They win by beating ${s.revealedCount} cells.`}
        </div>
      )}

      <div className="relative max-w-full">
        <Board
          width={width}
          height={height}
          cells={s.cells}
          flags={s.flags}
          interactive={interactive}
          mines={mines}
          hitIdx={s.hit ? s.hit.y * width + s.hit.x : -1}
          flagMode={flagMode}
          onReveal={onReveal}
          onChord={onChord}
          onFlag={onFlag}
        />
      </div>

      {interactive && (
        <button
          onClick={() => setFlagMode((f) => !f)}
          className={`rounded-full border px-5 py-2 text-sm font-semibold transition sm:hidden ${
            flagMode ? 'border-amber-400 bg-amber-400/20 text-amber-200' : 'border-slate-600 text-slate-300'
          }`}
        >
          {flagMode ? '🚩 Flag mode: tap to flag' : '👆 Reveal mode: long-press to flag'}
        </button>
      )}
    </div>
  );
}
