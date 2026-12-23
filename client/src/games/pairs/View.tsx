import { PAIR_SYMBOLS, type PairsInfo, type PairsResume, type PairsReveal, type PairsUpdate } from '@duels/shared';
import { useEffect, useRef, useState } from 'react';
import { MatchClock } from '../../components/MatchClock';
import { sendInput, useSocketEvent } from '../../platform/hooks';
import type { GameViewProps } from '../types';

interface S {
  /** symbol per card if known face-up, else -1 */
  face: number[];
  matched: boolean[];
  /** cards shown face-up temporarily (open card or a failed pair) */
  showing: number[];
  flips: number;
  pairs: number;
  endedAt?: number;
}

const fresh = (n: number): S => ({ face: new Array(n).fill(-1), matched: new Array(n).fill(false), showing: [], flips: 0, pairs: 0 });

export default function PairsView({ m }: GameViewProps) {
  const { cols, rows } = m.found.info as PairsInfo;
  const n = cols * rows;
  const [s, setS] = useState(() => fresh(n));
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => setS(fresh(n)), [m.found.matchId, n]);
  useEffect(() => {
    const r = m.resume?.data as PairsResume | undefined;
    if (!r) return;
    const st = fresh(n);
    for (const [i, sym] of r.matched) {
      st.face[i] = sym;
      st.matched[i] = true;
    }
    if (r.open) {
      st.face[r.open[0]] = r.open[1];
      st.showing = [r.open[0]];
    }
    st.flips = r.flips;
    st.pairs = r.matched.length / 2;
    if (st.pairs === n / 2) st.endedAt = m.resume!.at;
    setS(st);
  }, [m.resume, n]);

  useSocketEvent('game:update', (raw) => {
    const u = raw as PairsUpdate;
    setS((prev) => {
      const st: S = { ...prev, face: prev.face.slice(), matched: prev.matched.slice(), flips: u.flips, pairs: u.matched };
      st.showing = [];
      st.face[u.i] = u.s;
      if (!u.pair) st.showing = [u.i];
      else if (u.pair.match) {
        st.matched[u.pair.a] = st.matched[u.pair.b] = true;
        st.showing = [];
      } else {
        st.showing = [u.pair.a, u.pair.b];
        clearTimeout(hideTimer.current);
        hideTimer.current = setTimeout(() => setS((x) => (x.showing.includes(u.pair!.a) ? { ...x, showing: [] } : x)), 800);
      }
      if (st.pairs === n / 2) st.endedAt = Date.now();
      return st;
    });
  });
  useEffect(() => () => clearTimeout(hideTimer.current), []);

  const reveal = m.over?.reveal as PairsReveal | undefined;
  const playing = m.phase === 'playing' && s.endedAt === undefined;
  const flip = (i: number) => {
    if (!playing || s.matched[i] || (s.showing.length === 1 && s.showing[0] === i)) return;
    // If a failed pair is still showing, hide it right away.
    if (s.showing.length === 2) setS((x) => ({ ...x, showing: [] }));
    sendInput({ i });
  };
  const stoppedMs = m.over ? m.over.you.timeMs : s.endedAt && m.startedAt ? s.endedAt + m.clockOffset - m.startedAt : undefined;
  const size = cols <= 4 ? 'w-16 h-16 sm:w-20 sm:h-20 text-3xl sm:text-4xl' : 'w-11 h-11 sm:w-16 sm:h-16 text-2xl sm:text-3xl';

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div className="flex items-center gap-5 text-lg">
        <span className="tabular-nums">
          Pairs <span className="text-sky-300">{s.pairs}</span>/{n / 2}
        </span>
        <span className="text-sm text-slate-400 tabular-nums">{s.flips} flips</span>
        <MatchClock m={m} stoppedMs={stoppedMs} />
      </div>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {Array.from({ length: n }, (_, i) => {
          const up = s.matched[i] || s.showing.includes(i);
          const sym = up ? s.face[i] : reveal ? reveal.layout[i] : -1;
          const ghost = !up && reveal;
          return (
            <button
              key={i}
              onClick={() => flip(i)}
              disabled={!playing}
              className={`${size} flex items-center justify-center rounded-xl border transition select-none ${
                s.matched[i]
                  ? 'border-emerald-500/40 bg-emerald-500/10'
                  : up
                    ? 'border-sky-400/60 bg-sky-500/15'
                    : 'border-slate-700 bg-slate-800 hover:bg-slate-700 enabled:active:scale-95'
              } ${ghost ? 'opacity-40' : ''}`}
            >
              {sym >= 0 ? PAIR_SYMBOLS[sym] : ''}
            </button>
          );
        })}
      </div>
      {s.endedAt !== undefined && m.phase === 'playing' && <div className="text-sm text-slate-400">All matched! Waiting for the result…</div>}
    </div>
  );
}
