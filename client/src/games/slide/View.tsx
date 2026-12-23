import { slideEngine, type SlideInput, type SlideView } from '@duels/shared';
import { LiveGame, type LiveGameConfig } from '../../platform/LiveGame';
import type { GameViewProps } from '../types';

const KEYS: Record<string, 0 | 1 | 2 | 3> = { ArrowUp: 0, w: 0, W: 0, ArrowRight: 1, d: 1, D: 1, ArrowDown: 2, s: 2, S: 2, ArrowLeft: 3, a: 3, A: 3 };

let lastN = 3;

function render(ctx: CanvasRenderingContext2D, v: SlideView, w: number, h: number, mini: boolean) {
  if (!mini) lastN = v.n;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, w, h);
  const gap = w * 0.02;
  const cs = (w - gap * (v.n + 1)) / v.n;
  v.tiles.forEach((t, i) => {
    if (!t) return;
    const x = gap + (i % v.n) * (cs + gap);
    const y = gap + Math.floor(i / v.n) * (cs + gap);
    const home = t === i + 1;
    ctx.fillStyle = v.solved ? '#059669' : home ? '#0e7490' : '#334155';
    ctx.beginPath();
    ctx.roundRect(x, y, cs, cs, cs * 0.12);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.font = `800 ${cs * 0.42}px ui-sans-serif, system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(t), x + cs / 2, y + cs / 2 + 1);
  });
  ctx.textAlign = 'start';
  ctx.textBaseline = 'alphabetic';
}

const cfg: LiveGameConfig<unknown, SlideInput, SlideView> = {
  engine: slideEngine as never,
  render,
  aspect: 1,
  keys: (e) => (e.key in KEYS ? { d: KEYS[e.key] } : null),
  tap: (fx, fy) => ({ c: Math.min(lastN - 1, Math.floor(fy * lastN)) * lastN + Math.min(lastN - 1, Math.floor(fx * lastN)) }),
  scoreName: 'In place',
  hint: 'Click a tile in line with the gap · arrow keys move a tile into the gap',
};

export default function SlideGame({ m }: GameViewProps) {
  return <LiveGame m={m} cfg={cfg} />;
}
