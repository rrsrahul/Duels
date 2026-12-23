import type { Seat, TurnInfo, TurnView } from '@duels/shared';
import { useEffect, useState } from 'react';
import { sendInput, useNow, useSocketEvent } from '../../platform/hooks';
import type { MatchView } from '../../store';

export type TurnKind = 'columns' | 'cells';

const MARK = {
  columns: (seat: number, mine: boolean) => (
    <span className={`block h-[78%] w-[78%] rounded-full shadow-inner ${mine ? 'bg-amber-400' : 'bg-sky-400'} ${seat < 0 ? 'hidden' : ''}`} />
  ),
  cells: (seat: number, mine: boolean) =>
    seat < 0 ? null : <span className={`text-4xl font-black sm:text-5xl ${mine ? 'text-amber-300' : 'text-sky-300'}`}>{seat === 0 ? '✕' : '◯'}</span>,
};

export function TurnBoard({ m, kind }: { m: MatchView; kind: TurnKind }) {
  const info = m.found.info as TurnInfo;
  const me = m.found.seat as Seat;
  const [v, setV] = useState<TurnView | null>(null);
  const [hoverCol, setHoverCol] = useState(-1);
  const now = useNow(m.phase === 'playing', 100);

  useEffect(() => setV(null), [m.found.matchId]);
  useEffect(() => {
    if (m.start) setV(m.start as TurnView);
  }, [m.start]);
  useEffect(() => {
    if (m.resume?.data) setV(m.resume.data as TurnView);
  }, [m.resume]);
  useSocketEvent('game:update', (u) => setV(u as TurnView));

  if (!v) return <div className="h-64" />;
  const myTurn = m.phase === 'playing' && !v.roundEnd && v.toMove === me;
  const serverNow = now + m.clockOffset;
  const left = v.deadline ? Math.max(0, v.deadline - serverNow) : 0;
  const frac = v.deadline ? left / info.moveMs : 0;
  const win = new Set(v.roundEnd?.line ?? []);

  const play = (i: number) => {
    if (!myTurn) return;
    if (kind === 'columns') sendInput({ c: i % info.cols });
    else if (v.cells[i] === -1) sendInput({ i });
  };

  let status: string;
  if (v.roundEnd) {
    const w = v.roundEnd.winner;
    const single = info.roundsToWin === 1;
    status = single && w !== 'draw' && !v.roundEnd.timeout ? (w === me ? 'You connected four!' : 'They connected four') : w === 'draw' ? (single ? 'Board full: draw' : 'Round drawn') : w === me ? (v.roundEnd.timeout ? 'They ran out of time: round to you' : 'You took the round!') : v.roundEnd.timeout ? 'You ran out of time' : 'They took the round';
  } else status = v.toMove === me ? 'Your move' : 'Their move';

  const cell = kind === 'columns' ? 'h-11 w-11 sm:h-14 sm:w-14' : 'h-20 w-20 sm:h-24 sm:w-24';

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div className="flex items-center gap-4 text-lg">
        <span className="flex items-center gap-2 text-sm text-slate-300">
          You
          {kind === 'columns' ? (
            <span className="inline-block h-4 w-4 rounded-full bg-amber-400" />
          ) : (
            <span className="font-black text-amber-300">{me === 0 ? '✕' : '◯'}</span>
          )}
        </span>
        <span className={`font-semibold ${v.roundEnd ? 'text-slate-200' : v.toMove === me ? 'text-amber-300' : 'text-sky-300'}`}>{status}</span>
        {info.roundsToWin > 1 && (
          <span className="text-sm tabular-nums text-slate-400">
            Round {v.round} · <span className="text-amber-300">{v.wins[me]}</span>–<span className="text-sky-300">{v.wins[1 - me]}</span>
          </span>
        )}
      </div>
      <div className="h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-slate-800">
        <div
          className={`h-full transition-[width] duration-100 ${v.toMove === me ? 'bg-amber-400' : 'bg-sky-400'} ${frac < 0.25 ? 'animate-pulse bg-rose-500' : ''}`}
          style={{ width: `${frac * 100}%` }}
        />
      </div>
      <div className="text-xs tabular-nums text-slate-500">{v.deadline ? `${(left / 1000).toFixed(1)} s` : ' '}</div>
      <div
        className={`grid gap-1.5 rounded-2xl p-2 ${kind === 'columns' ? 'bg-indigo-900/60' : 'bg-slate-800/40'}`}
        style={{ gridTemplateColumns: `repeat(${info.cols}, minmax(0, 1fr))` }}
        onMouseLeave={() => setHoverCol(-1)}
      >
        {v.cells.map((c, i) => {
          const col = i % info.cols;
          const highlight = kind === 'columns' && myTurn && hoverCol === col;
          return (
            <button
              key={i}
              onClick={() => play(i)}
              onMouseEnter={() => setHoverCol(col)}
              disabled={!myTurn}
              className={`${cell} flex items-center justify-center ${kind === 'columns' ? 'rounded-full bg-slate-950/80' : 'rounded-xl bg-slate-900'} ${
                highlight ? 'ring-2 ring-amber-400/40' : ''
              } ${win.has(i) ? 'ring-4 ring-emerald-400' : ''} ${i === v.last && !win.has(i) ? 'ring-2 ring-slate-400/60' : ''} ${myTurn && (kind === 'columns' || c === -1) ? 'cursor-pointer' : ''}`}
            >
              {MARK[kind](c, c === me)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
