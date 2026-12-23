import {
  PAIRS_VARIANTS,
  decideGoalRace,
  pairsLayout,
  type DuelResult,
  type PairsInfo,
  type PairsResume,
  type PairsReveal,
  type PairsUpdate,
  type Seat,
} from '@duels/shared';
import type { GameSession, SessionFactory } from './types';

interface P {
  matched: boolean[];
  open: number | null;
  flips: number;
  pairs: number;
  finishedAt: number | null;
}

/** Memory match: the layout stays on the server; each flip reveals one card to its player only. */
export const pairsSession: SessionFactory = (variant, seed, ctx): GameSession => {
  const size = PAIRS_VARIANTS[variant] ?? PAIRS_VARIANTS['4x4'];
  const layout = pairsLayout(variant in PAIRS_VARIANTS ? variant : '4x4', seed);
  const total = layout.length / 2;
  const ps: [P, P] = [0, 1].map(() => ({ matched: new Array(layout.length).fill(false), open: null, flips: 0, pairs: 0, finishedAt: null })) as [P, P];

  const result = (seat: Seat): DuelResult => {
    const p = ps[seat];
    const end = p.finishedAt ?? ctx.now();
    const timeMs = ctx.startedAt() ? end - ctx.startedAt() : 0;
    const done = p.pairs === total;
    return { outcome: done ? 'complete' : 'playing', score: p.pairs, timeMs, label: done ? `Cleared in ${p.flips} flips` : `${p.pairs}/${total} pairs` };
  };

  return {
    info: (): PairsInfo => ({ cols: size.cols, rows: size.rows }),
    start() {
      for (const seat of [0, 1] as Seat[]) ctx.sendStart(seat, {});
    },
    input(seat, data) {
      const p = ps[seat];
      const i = (data as { i?: unknown } | null)?.i;
      if (p.finishedAt !== null || !Number.isInteger(i)) return;
      const c = i as number;
      if (c < 0 || c >= layout.length || p.matched[c] || p.open === c) return;
      p.flips++;
      const u: PairsUpdate = { i: c, s: layout[c], matched: p.pairs, flips: p.flips };
      if (p.open === null) p.open = c;
      else {
        const a = p.open;
        const match = layout[a] === layout[c];
        if (match) {
          p.matched[a] = p.matched[c] = true;
          p.pairs++;
        }
        p.open = null;
        u.pair = { a, b: c, match };
        u.matched = p.pairs;
      }
      ctx.sendUpdate(seat, u);
      if (p.pairs === total) {
        p.finishedAt = ctx.now();
        ctx.finished(seat);
      } else if (u.pair?.match) ctx.changed();
    },
    result,
    decide: () => decideGoalRace(result(0), result(1)),
    resume: (seat): PairsResume => {
      const p = ps[seat];
      return {
        matched: layout.flatMap((s, i) => (p.matched[i] ? [[i, s] as [number, number]] : [])),
        open: p.open === null ? null : [p.open, layout[p.open]],
        flips: p.flips,
      };
    },
    reveal: (): PairsReveal => ({ layout }),
    forfeit(seat) {
      if (ps[seat].finishedAt === null) ps[seat].finishedAt = ctx.now();
    },
    dispose() {},
  };
};
