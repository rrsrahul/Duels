import { GAMES, type DuelResult, type OverReason, type Winner } from '@duels/shared';
import { Suspense } from 'react';
import { CLIENT_GAMES } from '../games/registry';
import { useNow } from '../platform/hooks';
import { fmtSec, type MatchView } from '../store';

function OpponentChip({ m }: { m: MatchView }) {
  const now = useNow(!m.opponentConnected, 250);
  let body: React.ReactNode;
  if (!m.opponentConnected && m.phase !== 'over') {
    const left = Math.max(0, Math.ceil(((m.opponentGraceUntil ?? now) - now) / 1000));
    body = <span className="text-amber-300">⚠ Disconnected · {left}s</span>;
  } else if (m.opponentFinished) {
    const r = m.opponentFinished;
    const tone = r.outcome === 'complete' ? 'text-emerald-300' : r.outcome === 'failed' ? 'text-rose-300' : 'text-slate-300';
    body = (
      <span className={tone}>
        {r.label} · {fmtSec(r.timeMs)}s
      </span>
    );
  } else if (m.phase === 'countdown') {
    body = <span className="text-slate-400">Ready</span>;
  } else {
    body = (
      <span className="flex items-center gap-1.5 text-slate-400">
        <span className="h-2 w-2 animate-pulse rounded-full bg-sky-400" /> Playing…
      </span>
    );
  }
  return (
    <div className="flex min-w-0 flex-col items-end text-right">
      <span className="max-w-[9rem] truncate text-sm font-semibold">{m.found.opponent.name}</span>
      <span className="text-xs">{body}</span>
    </div>
  );
}

const REASONS: Record<OverReason, Record<Winner, string>> = {
  completed: { you: 'You finished first!', opponent: 'Your opponent finished first.', draw: 'You both finished at the same moment.' },
  failed: { you: 'Both runs ended early. You got further.', opponent: 'Both runs ended early. Your opponent got further.', draw: 'Both runs ended with identical progress.' },
  clinched: { you: 'Your opponent was out and you pulled ahead.', opponent: 'You were out and your opponent pulled ahead.', draw: '' },
  score: { you: 'Higher score wins. That was you.', opponent: 'Your opponent scored higher.', draw: 'Dead even on score and time.' },
  line: { you: 'You won on the board!', opponent: 'Your opponent won on the board.', draw: '' },
  'board-full': { you: '', opponent: '', draw: 'The board filled up. It’s a draw.' },
  disconnect: { you: 'Your opponent disconnected.', opponent: 'You were disconnected for too long.', draw: '' },
  forfeit: { you: 'Your opponent left the match.', opponent: 'You left the match.', draw: '' },
  timeout: { you: 'Time limit reached. You were ahead.', opponent: 'Time limit reached. Your opponent was ahead.', draw: 'Time limit reached, level on score.' },
  'move-time': { you: 'Your opponent ran out of time on a move.', opponent: 'You ran out of time on a move.', draw: '' },
};

const icon = (r: DuelResult) => (r.outcome === 'complete' ? '✅' : r.outcome === 'failed' ? '💥' : r.outcome === 'timeup' ? '⏱' : '🏃');

function ResultPanel({ m, onRematch, onLeave }: { m: MatchView; onRematch(): void; onLeave(): void }) {
  const o = m.over!;
  const title = o.winner === 'you' ? 'You win! 🎉' : o.winner === 'opponent' ? 'You lose' : 'Draw';
  const color = o.winner === 'you' ? 'text-emerald-300' : o.winner === 'opponent' ? 'text-rose-300' : 'text-slate-200';
  const r = m.rematch;
  return (
    <div className="animate-slide-in w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900/95 p-5 shadow-2xl">
      <h2 className={`text-center text-3xl font-black ${color}`}>{title}</h2>
      <p className="mt-1 text-center text-sm text-slate-400">
        {o.reason === 'score' && o.winner !== 'draw' && o.you.score === o.opponent.score
          ? `Level on score. ${o.winner === 'you' ? 'You' : 'Your opponent'} lasted longer.`
          : REASONS[o.reason][o.winner]}
      </p>
      <table className="mt-4 w-full text-sm">
        <thead className="text-xs uppercase tracking-wider text-slate-500">
          <tr>
            <th className="py-1 text-left font-medium" />
            <th className="py-1 text-right font-medium">Result</th>
            <th className="py-1 text-right font-medium">Score</th>
            <th className="py-1 text-right font-medium">Time</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {(
            [
              ['You', o.you],
              [m.found.opponent.name, o.opponent],
            ] as const
          ).map(([label, res]) => (
            <tr key={label} className="border-t border-slate-800">
              <td className="max-w-[8rem] truncate py-2 font-semibold">{label}</td>
              <td className="py-2 text-right">
                {icon(res)} {res.label}
              </td>
              <td className="py-2 text-right">{res.score}</td>
              <td className="py-2 text-right font-mono">{fmtSec(res.timeMs)}s</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-5 flex gap-2">
        <button
          onClick={onRematch}
          disabled={r?.you || r?.opponentLeft}
          className={`flex-1 rounded-xl px-4 py-3 font-bold transition disabled:opacity-60 ${
            r?.opponent && !r.you ? 'animate-pulse bg-emerald-500 text-slate-950' : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
          }`}
        >
          {r?.opponentLeft ? 'Opponent left' : r?.you ? 'Waiting for opponent…' : r?.opponent ? 'Accept rematch' : 'Rematch'}
        </button>
        <button onClick={onLeave} className="rounded-xl border border-slate-600 px-4 py-3 font-semibold hover:bg-slate-800">
          Lobby
        </button>
      </div>
    </div>
  );
}

interface Props {
  m: MatchView;
  onRematch(): void;
  onLeave(): void;
}

export function MatchScreen({ m, onRematch, onLeave }: Props) {
  const meta = GAMES[m.found.game];
  const variant = meta.variants.find((v) => v.id === m.found.variant);
  const Game = CLIENT_GAMES[m.found.game]?.View;

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div className="flex w-full max-w-3xl items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-2xl">{meta.icon}</span>
          <div className="min-w-0">
            <div className="truncate font-semibold">{meta.name}</div>
            <div className="truncate text-xs text-slate-500">{variant && variant.id !== 'standard' ? variant.label : meta.tagline}</div>
          </div>
        </div>
        <OpponentChip m={m} />
      </div>

      <div className="relative w-full">
        <Suspense fallback={<div className="py-20 text-center text-slate-500">Loading…</div>}>{Game ? <Game m={m} /> : null}</Suspense>
        {m.phase === 'countdown' && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center rounded-xl bg-slate-950/80 backdrop-blur-sm">
            <span className="text-sm uppercase tracking-widest text-slate-400">vs {m.found.opponent.name}</span>
            <span key={m.countdown ?? 'x'} className="animate-pop text-8xl font-black text-sky-300">
              {m.countdown ?? '…'}
            </span>
            <span className="mt-3 max-w-xs text-center text-xs text-slate-400">{meta.rule}</span>
          </div>
        )}
      </div>

      {m.phase === 'over' && m.over && <ResultPanel m={m} onRematch={onRematch} onLeave={onLeave} />}

      {m.phase !== 'over' && (
        <button
          onClick={() => {
            if (confirm('Leave the match? This counts as a loss.')) onLeave();
          }}
          className="text-xs text-slate-500 hover:text-slate-300"
        >
          Forfeit
        </button>
      )}
    </div>
  );
}
