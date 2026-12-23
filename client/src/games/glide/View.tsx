import { GL, glideEngine, type GlideInput, type GlideView } from '@duels/shared';
import { LiveGame, type LiveGameConfig } from '../../platform/LiveGame';
import type { GameViewProps } from '../types';

function render(ctx: CanvasRenderingContext2D, v: GlideView, w: number, h: number, mini: boolean) {
  const k = w / GL.W;
  ctx.save();
  ctx.scale(k, k);
  const sky = ctx.createLinearGradient(0, 0, 0, GL.H);
  sky.addColorStop(0, '#1e1b4b');
  sky.addColorStop(1, '#0f766e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, GL.W, GL.H);
  // distant hills, scrolling slowly
  ctx.fillStyle = 'rgba(15,23,42,0.35)';
  const off = (v.t * 0.5) % 120;
  for (let x = -off; x < GL.W + 120; x += 120) {
    ctx.beginPath();
    ctx.ellipse(x, GL.GROUND, 70, 46, 0, Math.PI, 0);
    ctx.fill();
  }
  // columns: crystal pillars
  for (const [x, g] of v.pipes) {
    const top = g - GL.GAP / 2;
    const bot = g + GL.GAP / 2;
    ctx.fillStyle = '#a78bfa';
    ctx.fillRect(x, 0, GL.PIPE_W, top);
    ctx.fillRect(x, bot, GL.PIPE_W, GL.GROUND - bot);
    ctx.fillStyle = '#c4b5fd';
    ctx.fillRect(x - 3, top - 10, GL.PIPE_W + 6, 10);
    ctx.fillRect(x - 3, bot, GL.PIPE_W + 6, 10);
  }
  ctx.fillStyle = '#134e4a';
  ctx.fillRect(0, GL.GROUND, GL.W, GL.H - GL.GROUND);
  // glider: a paper kite tilted by velocity (tilt via simple shear, no trig in the sim)
  ctx.save();
  ctx.translate(GL.X, v.y);
  ctx.rotate(Math.max(-0.5, Math.min(0.9, v.vy / 10)));
  ctx.fillStyle = v.alive ? '#fbbf24' : '#94a3b8';
  ctx.beginPath();
  ctx.moveTo(GL.R + 4, 0);
  ctx.lineTo(-GL.R, -GL.R);
  ctx.lineTo(-GL.R + 5, 0);
  ctx.lineTo(-GL.R, GL.R);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = 'bold 28px ui-sans-serif, system-ui';
  ctx.textAlign = 'center';
  ctx.fillText(String(v.score), GL.W / 2, 48);
  if (!v.started && !mini) {
    ctx.font = '14px ui-sans-serif, system-ui';
    ctx.fillText('Tap / Space to fly (you drop in 3 s)', GL.W / 2, GL.H / 2 + 50);
  }
  ctx.textAlign = 'start';
  ctx.restore();
  if (!v.alive) {
    ctx.fillStyle = 'rgba(244,63,94,0.18)';
    ctx.fillRect(0, 0, w, h);
  }
}

const cfg: LiveGameConfig<unknown, GlideInput, GlideView> = {
  engine: glideEngine as never,
  render,
  aspect: GL.W / GL.H,
  keys: (e) => (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' ? { f: 1 } : null),
  press: () => ({ f: 1 }),
  scoreName: 'Gaps',
  hint: 'Space / ↑ / click / tap to flap',
};

export default function GlideGame({ m }: GameViewProps) {
  return <LiveGame m={m} cfg={cfg} />;
}
