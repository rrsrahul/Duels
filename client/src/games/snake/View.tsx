import { snakeEngine, type Dir, type SnakeInput, type SnakeView } from '@duels/shared';
import { LiveGame, type LiveGameConfig } from '../../platform/LiveGame';
import type { GameViewProps } from '../types';

const KEYS: Record<string, Dir> = { ArrowUp: 0, w: 0, W: 0, ArrowRight: 1, d: 1, D: 1, ArrowDown: 2, s: 2, S: 2, ArrowLeft: 3, a: 3, A: 3 };

function render(ctx: CanvasRenderingContext2D, v: SnakeView, w: number, h: number, mini: boolean) {
  const cs = w / v.w;
  ctx.fillStyle = '#0b1324';
  ctx.fillRect(0, 0, w, h);
  // Checkerboard
  ctx.fillStyle = '#0f1a30';
  for (let y = 0; y < v.h; y++) for (let x = (y % 2); x < v.w; x += 2) ctx.fillRect(x * cs, y * cs, cs, cs);
  // Food
  if (v.food >= 0) {
    const fx = (v.food % v.w) * cs + cs / 2;
    const fy = Math.floor(v.food / v.w) * cs + cs / 2;
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(fx, fy, cs * 0.36, 0, Math.PI * 2);
    ctx.fill();
  }
  // Body
  const n = v.body.length;
  v.body.forEach((c, k) => {
    const x = (c % v.w) * cs;
    const y = Math.floor(c / v.w) * cs;
    const t = 1 - k / Math.max(n, 1);
    ctx.fillStyle = v.alive ? `hsl(${150 + 20 * (1 - t)}, 70%, ${35 + 25 * t}%)` : `hsl(0, 0%, ${30 + 20 * t}%)`;
    const pad = mini ? 0.5 : 1.5;
    ctx.beginPath();
    ctx.roundRect(x + pad, y + pad, cs - pad * 2, cs - pad * 2, cs * 0.25);
    ctx.fill();
  });
  if (!v.alive) {
    ctx.fillStyle = 'rgba(244,63,94,0.15)';
    ctx.fillRect(0, 0, w, h);
  }
}

const cfg: LiveGameConfig<unknown, SnakeInput, SnakeView> = {
  engine: snakeEngine as never,
  render,
  aspect: 1,
  keys: (e) => (e.key in KEYS ? { d: KEYS[e.key] } : null),
  swipe: (d) => ({ d }),
  scoreName: 'Food',
  hint: 'Arrows / WASD · swipe on touch',
};

export default function SnakeGame({ m }: GameViewProps) {
  return <LiveGame m={m} cfg={cfg} />;
}
