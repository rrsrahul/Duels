import { fromGridString, type SudokuResume, type SudokuReveal, type SudokuStart, type SudokuUpdate } from '@duels/shared';
import { useEffect, useMemo, useState } from 'react';
import { MatchClock } from '../../components/MatchClock';
import { sendInput, useSocketEvent } from '../../platform/hooks';
import type { GameViewProps } from '../types';

interface S {
  puzzle: number[];
  grid: number[];
  notes: number[]; // bitmask per cell
  penaltyMs: number;
  solved: boolean;
  wrongFlash: number;
  endedAt?: number;
}

const blank = (): S => ({ puzzle: new Array(81).fill(0), grid: new Array(81).fill(0), notes: new Array(81).fill(0), penaltyMs: 0, solved: false, wrongFlash: 0 });

export default function SudokuView({ m }: GameViewProps) {
  const [s, setS] = useState(blank);
  const [sel, setSel] = useState(-1);
  const [noteMode, setNoteMode] = useState(false);

  useEffect(() => {
    setS(blank());
    setSel(-1);
  }, [m.found.matchId]);
  useEffect(() => {
    if (!m.start) return;
    const p = fromGridString((m.start as SudokuStart).puzzle);
    setS({ ...blank(), puzzle: p, grid: p.slice() });
  }, [m.start]);
  useEffect(() => {
    const r = m.resume?.data as SudokuResume | undefined;
    if (!r) return;
    const solved = m.resume!.you.outcome === 'complete';
    setS((prev) => ({ ...blank(), notes: prev.notes, puzzle: fromGridString(r.puzzle), grid: fromGridString(r.grid), penaltyMs: r.penaltyMs, solved, endedAt: solved ? m.resume!.at : undefined }));
  }, [m.resume]);
  useSocketEvent('game:update', (raw) => {
    const u = raw as SudokuUpdate;
    setS((x) => ({ ...x, penaltyMs: u.penaltyMs, solved: !!u.solved, wrongFlash: u.wrong ? Date.now() : x.wrongFlash, endedAt: u.solved ? Date.now() : x.endedAt }));
  });

  const playing = m.phase === 'playing' && !s.solved;

  const conflicts = useMemo(() => {
    const bad = new Set<number>();
    for (let i = 0; i < 81; i++) {
      const v = s.grid[i];
      if (!v) continue;
      const r = Math.floor(i / 9);
      const c = i % 9;
      for (let j = 0; j < 81; j++) {
        if (j === i || s.grid[j] !== v) continue;
        const r2 = Math.floor(j / 9);
        const c2 = j % 9;
        if (r === r2 || c === c2 || (Math.floor(r / 3) === Math.floor(r2 / 3) && Math.floor(c / 3) === Math.floor(c2 / 3))) bad.add(i);
      }
    }
    return bad;
  }, [s.grid]);

  const set = (i: number, v: number) => {
    if (!playing || i < 0 || s.puzzle[i]) return;
    if (noteMode && v) {
      setS((x) => {
        if (x.grid[i]) return x;
        const notes = x.notes.slice();
        notes[i] ^= 1 << v;
        return { ...x, notes };
      });
      return;
    }
    if (s.grid[i] === v) return;
    setS((x) => {
      const grid = x.grid.slice();
      grid[i] = v;
      return { ...x, grid };
    });
    sendInput({ i, v });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (/^[1-9]$/.test(e.key)) set(sel, Number(e.key));
      else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') set(sel, 0);
      else if (e.key === 'n' || e.key === 'N') setNoteMode((x) => !x);
      else if (sel >= 0 && e.key.startsWith('Arrow')) {
        const d = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key] ?? 0;
        const n = sel + d;
        if (n >= 0 && n < 81 && !(d === -1 && sel % 9 === 0) && !(d === 1 && sel % 9 === 8)) setSel(n);
      } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const reveal = m.over?.reveal as SudokuReveal | undefined;
  const solution = reveal ? fromGridString(reveal.solution) : null;
  const stoppedMs = m.over ? m.over.you.timeMs : s.endedAt && m.startedAt ? s.endedAt + m.clockOffset - m.startedAt + s.penaltyMs : undefined;
  const selVal = sel >= 0 ? s.grid[sel] : 0;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!s.wrongFlash) return;
    const t = setTimeout(() => tick((x) => x + 1), 3000);
    return () => clearTimeout(t);
  }, [s.wrongFlash]);
  const recentWrong = Date.now() - s.wrongFlash < 3000;

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div className="flex items-center gap-5 text-lg">
        <MatchClock m={m} stoppedMs={stoppedMs} />
        {s.penaltyMs > 0 && <span className="text-sm text-rose-300">+{s.penaltyMs / 1000}s penalty</span>}
      </div>
      {recentWrong && playing && <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1 text-sm text-rose-200">Grid is full but not right: +30 s. Fix the mistakes.</div>}
      <div className="grid grid-cols-9 overflow-hidden rounded-lg border-2 border-slate-500 bg-slate-900 select-none">
        {s.grid.map((v, i) => {
          const r = Math.floor(i / 9);
          const c = i % 9;
          const clue = s.puzzle[i] > 0;
          const peer = sel >= 0 && (Math.floor(sel / 9) === r || sel % 9 === c || (Math.floor(sel / 27) === Math.floor(r / 3) && Math.floor((sel % 9) / 3) === Math.floor(c / 3)));
          const same = selVal && v === selVal;
          const showSol = solution && !v;
          const wrongAtEnd = solution && v && !clue && v !== solution[i];
          return (
            <button
              key={i}
              onClick={() => setSel(i)}
              className={`relative flex h-9 w-9 items-center justify-center text-lg sm:h-11 sm:w-11 sm:text-xl ${c % 3 === 2 && c < 8 ? 'border-r-2 border-r-slate-500' : 'border-r border-r-slate-700'} ${
                r % 3 === 2 && r < 8 ? 'border-b-2 border-b-slate-500' : 'border-b border-b-slate-700'
              } ${i === sel ? 'bg-sky-600/40' : same ? 'bg-sky-500/20' : peer ? 'bg-slate-800' : ''} ${clue ? 'font-bold text-slate-100' : conflicts.has(i) || wrongAtEnd ? 'text-rose-400' : 'text-sky-300'}`}
            >
              {v ? v : showSol ? <span className="text-slate-600">{solution[i]}</span> : s.notes[i] ? (
                <span className="grid grid-cols-3 text-[8px] leading-[9px] text-slate-400 sm:text-[10px] sm:leading-[11px]">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                    <span key={d} className="w-2 text-center sm:w-3">{s.notes[i] & (1 << d) ? d : ''}</span>
                  ))}
                </span>
              ) : ''}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
          <button key={d} onClick={() => set(sel, d)} disabled={!playing} className="h-10 w-9 rounded-lg bg-slate-800 text-lg font-semibold hover:bg-slate-700 disabled:opacity-40 sm:w-10">
            {d}
          </button>
        ))}
        <button onClick={() => set(sel, 0)} disabled={!playing} className="h-10 rounded-lg bg-slate-800 px-3 text-sm hover:bg-slate-700 disabled:opacity-40">
          Erase
        </button>
        <button onClick={() => setNoteMode((x) => !x)} className={`h-10 rounded-lg px-3 text-sm ${noteMode ? 'bg-amber-500/30 text-amber-200' : 'bg-slate-800 hover:bg-slate-700'}`}>
          ✎ Notes {noteMode ? 'on' : 'off'}
        </button>
      </div>
      <div className="text-xs text-slate-500">Type 1–9 · Backspace erases · arrows move · N toggles notes</div>
      {s.solved && m.phase === 'playing' && <div className="text-sm text-emerald-300">Solved! Waiting for the result…</div>}
    </div>
  );
}
