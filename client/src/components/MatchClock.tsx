import { useNow } from '../platform/hooks';
import { fmtSec, type MatchView } from '../store';

/** Elapsed match time from the server's start stamp. Freezes at `stoppedMs` or match end. */
export function MatchClock({ m, stoppedMs, limitMs }: { m: MatchView; stoppedMs?: number; limitMs?: number }) {
  const running = m.phase === 'playing' && stoppedMs === undefined;
  const now = useNow(running);
  let ms = 0;
  if (stoppedMs !== undefined) ms = stoppedMs;
  else if (m.over) ms = m.over.you.timeMs;
  else if (m.startedAt) ms = now + m.clockOffset - m.startedAt;
  if (limitMs !== undefined) {
    const left = Math.max(0, limitMs - ms);
    const s = Math.ceil(left / 1000);
    return (
      <span className={`font-mono tabular-nums ${s <= 10 && running ? 'text-rose-300' : ''}`}>
        ⏱ {Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}
      </span>
    );
  }
  return <span className="font-mono tabular-nums">⏱ {fmtSec(ms)}s</span>;
}
