import { BR, bricksEngine, bricksLayout, type BricksInput, type BricksView } from '@duels/shared';
import { LiveGame, type LiveGameConfig } from '../../platform/LiveGame';
import type { GameViewProps } from '../types';

const ROW_COLORS = ['#f472b6', '#fb923c', '#facc15', '#4ade80', '#22d3ee', '#a78bfa'];
const LEFT = ['ArrowLeft', 'a', 'A'];
const RIGHT = ['ArrowRight', 'd', 'D'];
const held = { l: false, r: false };
const dir = (): -1 | 0 | 1 => (held.l === held.r ? 0 : held.l ? -1 : 1);

function render(ctx: CanvasRenderingContext2D, v: BricksView, w: number, h: number) {
  const k = w / BR.W;
  ctx.save();
  ctx.scale(k, k);
  ctx.fillStyle = '#0b1324';
  ctx.fillRect(0, 0, BR.W, BR.H);
  for (let i = 0; i < v.hp.length; i++) {
    const hp = v.hp.charCodeAt(i) - 48;
    if (!hp) continue;
    const r = Math.floor(i / BR.COLS);
    const c = i % BR.COLS;
    ctx.fillStyle = ROW_COLORS[r % ROW_COLORS.length];
    ctx.globalAlpha = hp === 2 ? 1 : 0.75;
    ctx.beginPath();
    ctx.roundRect(bricksLayout.brickX(c), bricksLayout.brickY(r), BR.BW, BR.BH, 3);
    ctx.fill();
    if (hp === 2) {
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = v.alive ? '#e2e8f0' : '#64748b';
  ctx.beginPath();
  ctx.roundRect(v.px - BR.PW / 2, BR.PY, BR.PW, BR.PH, 4);
  ctx.fill();
  if (v.alive) {
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(v.bx, v.by, BR.BALL / 2 + 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#94a3b8';
  ctx.font = '11px ui-sans-serif, system-ui';
  ctx.fillText(`${'●'.repeat(Math.max(0, v.lives))}  wall ${v.level + 1}`, 6, 20);
  ctx.restore();
  if (!v.alive) {
    ctx.fillStyle = 'rgba(244,63,94,0.15)';
    ctx.fillRect(0, 0, w, h);
  }
}

const cfg: LiveGameConfig<unknown, BricksInput, BricksView> = {
  engine: bricksEngine as never,
  render,
  aspect: BR.W / BR.H,
  keys: (e) => {
    if (LEFT.includes(e.key)) held.l = true;
    else if (RIGHT.includes(e.key)) held.r = true;
    else return null;
    return { m: dir() };
  },
  keyUp: (e) => {
    if (LEFT.includes(e.key)) held.l = false;
    else if (RIGHT.includes(e.key)) held.r = false;
    else return null;
    return { m: dir() };
  },
  drag: (fx) => ({ x: Math.round(Math.max(0, Math.min(1, fx)) * BR.W) }),
  hint: 'Move the mouse or drag to steer · ←→ also work',
};

export default function BricksGame({ m }: GameViewProps) {
  return <LiveGame m={m} cfg={cfg} />;
}
