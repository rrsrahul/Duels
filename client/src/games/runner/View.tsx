import { RN, runnerEngine, type RunnerInput, type RunnerView } from '@duels/shared';
import { LiveGame, type LiveGameConfig } from '../../platform/LiveGame';
import type { GameViewProps } from '../types';

function render(ctx: CanvasRenderingContext2D, v: RunnerView, w: number, h: number) {
  const k = w / RN.W;
  ctx.save();
  ctx.scale(k, k);
  ctx.fillStyle = '#0c1222';
  ctx.fillRect(0, 0, RN.W, RN.H);
  // stars parallax
  ctx.fillStyle = 'rgba(148,163,184,0.5)';
  for (let i = 0; i < 14; i++) {
    const x = (((i * 97 - v.dist * 2) % RN.W) + RN.W) % RN.W;
    ctx.fillRect(x, 20 + ((i * 53) % 90), 2, 2);
  }
  // ground
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, RN.GROUND, RN.W, RN.H - RN.GROUND);
  ctx.strokeStyle = '#334155';
  ctx.setLineDash([10, 14]);
  ctx.lineDashOffset = v.dist * 10;
  ctx.beginPath();
  ctx.moveTo(0, RN.GROUND + 12);
  ctx.lineTo(RN.W, RN.GROUND + 12);
  ctx.stroke();
  ctx.setLineDash([]);
  // obstacles: neon crates
  for (const [x, ow, oh] of v.obs) {
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.roundRect(x, RN.GROUND - oh, ow, oh, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(x + 3, RN.GROUND - oh + 3, ow - 6, 3);
  }
  // runner: a rounded robot block with legs that alternate
  const y = v.y;
  ctx.fillStyle = v.alive ? '#38bdf8' : '#64748b';
  ctx.beginPath();
  ctx.roundRect(RN.X, y, RN.PW, RN.PH - 8, 5);
  ctx.fill();
  ctx.fillStyle = '#0c1222';
  ctx.fillRect(RN.X + 13, y + 6, 4, 4);
  ctx.fillStyle = v.alive ? '#7dd3fc' : '#64748b';
  const step = v.grounded && v.alive ? Math.floor(v.t / 6) % 2 : 0;
  ctx.fillRect(RN.X + 3 + step * 2, y + RN.PH - 8, 5, 8);
  ctx.fillRect(RN.X + RN.PW - 8 - step * 2, y + RN.PH - 8, 5, 8);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 16px ui-monospace, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`${v.dist} m`, RN.W - 10, 24);
  ctx.textAlign = 'start';
  ctx.restore();
  if (!v.alive) {
    ctx.fillStyle = 'rgba(244,63,94,0.15)';
    ctx.fillRect(0, 0, w, h);
  }
}

const cfg: LiveGameConfig<unknown, RunnerInput, RunnerView> = {
  engine: runnerEngine as never,
  render,
  aspect: RN.W / RN.H,
  keys: (e) => (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' ? { j: 1 } : null),
  press: () => ({ j: 1 }),
  scoreName: 'Metres',
  hint: 'Space / ↑ / click / tap to jump',
};

export default function RunnerGame({ m }: GameViewProps) {
  return <LiveGame m={m} cfg={cfg} />;
}
