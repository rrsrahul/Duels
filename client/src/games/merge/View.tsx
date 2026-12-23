import { mergeEngine, type MergeInput, type MergeView } from '@duels/shared';
import { LiveGame, type LiveGameConfig } from '../../platform/LiveGame';
import type { GameViewProps } from '../types';

const KEYS: Record<string, MergeInput['d']> = { ArrowUp: 0, w: 0, W: 0, ArrowRight: 1, d: 1, D: 1, ArrowDown: 2, s: 2, S: 2, ArrowLeft: 3, a: 3, A: 3 };

// Cool-to-warm ramp, own palette.
const TILE = ['#1e293b', '#334155', '#3b4a63', '#0e7490', '#0891b2', '#0d9488', '#059669', '#65a30d', '#ca8a04', '#ea580c', '#dc2626', '#db2777', '#9333ea'];

function render(ctx: CanvasRenderingContext2D, v: MergeView, w: number, h: number, mini: boolean) {
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, w, h);
  const gap = w * 0.025;
  const cs = (w - gap * 5) / 4;
  for (let i = 0; i < 16; i++) {
    const x = gap + (i % 4) * (cs + gap);
    const y = gap + Math.floor(i / 4) * (cs + gap);
    const e = v.g[i];
    ctx.fillStyle = TILE[Math.min(e, TILE.length - 1)];
    ctx.beginPath();
    ctx.roundRect(x, y, cs, cs, cs * 0.12);
    ctx.fill();
    if (e) {
      const val = String(2 ** e);
      ctx.fillStyle = e <= 2 ? '#cbd5e1' : '#fff';
      ctx.font = `800 ${cs * (val.length <= 2 ? 0.42 : val.length === 3 ? 0.34 : 0.27)}px ui-sans-serif, system-ui`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(val, x + cs / 2, y + cs / 2 + (mini ? 0 : 1));
    }
  }
  ctx.textAlign = 'start';
  ctx.textBaseline = 'alphabetic';
  if (v.over || v.won) {
    ctx.fillStyle = v.won ? 'rgba(16,185,129,0.18)' : 'rgba(244,63,94,0.15)';
    ctx.fillRect(0, 0, w, h);
  }
}

const cfg: LiveGameConfig<unknown, MergeInput, MergeView> = {
  engine: mergeEngine as never,
  render,
  aspect: 1,
  keys: (e) => (e.key in KEYS ? { d: KEYS[e.key] } : null),
  swipe: (d) => ({ d }),
  hint: 'Arrows / WASD · swipe on touch',
};

export default function MergeGame({ m }: GameViewProps) {
  return <LiveGame m={m} cfg={cfg} />;
}
