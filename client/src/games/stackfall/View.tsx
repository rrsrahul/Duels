import { shapeCells, stackfallEngine, type StackAction, type StackInput, type StackView } from '@duels/shared';
import { LiveGame, type LiveGameConfig } from '../../platform/LiveGame';
import type { GameViewProps } from '../types';

// Original palette (not any branded game's colours).
const COLORS = ['', '#22d3ee', '#a78bfa', '#fb923c', '#facc15', '#4ade80', '#f472b6', '#60a5fa'];

const KEYS: Record<string, StackAction> = {
  ArrowLeft: 'L', a: 'L', A: 'L',
  ArrowRight: 'R', d: 'R', D: 'R',
  ArrowUp: 'CW', x: 'CW', X: 'CW', w: 'CW', W: 'CW',
  z: 'CCW', Z: 'CCW',
  ArrowDown: 'SD', s: 'SD', S: 'SD',
  ' ': 'HD',
};

/** Board area is 10 columns; a 3-column side panel shows the next piece and stats. */
const COLS = 10;
const SIDE = 4;

function block(ctx: CanvasRenderingContext2D, x: number, y: number, cs: number, color: string, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x + 1, y + 1, cs - 2, cs - 2, cs * 0.18);
  ctx.fill();
  ctx.globalAlpha = alpha * 0.25;
  ctx.fillStyle = '#fff';
  ctx.fillRect(x + 2, y + 2, cs - 4, cs * 0.18);
  ctx.globalAlpha = 1;
}

function render(ctx: CanvasRenderingContext2D, v: StackView, w: number, h: number, mini: boolean) {
  const cs = w / (COLS + SIDE);
  const bw = cs * COLS;
  ctx.fillStyle = '#0b1324';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#0f1a30';
  ctx.fillRect(0, 0, bw, h);
  // grid lines
  if (!mini) {
    ctx.strokeStyle = 'rgba(148,163,184,0.06)';
    for (let x = 1; x < v.w; x++) {
      ctx.beginPath();
      ctx.moveTo(x * cs, 0);
      ctx.lineTo(x * cs, h);
      ctx.stroke();
    }
  }
  for (let i = 0; i < v.grid.length; i++) {
    const c = v.grid.charCodeAt(i) - 48;
    if (c) block(ctx, (i % v.w) * cs, Math.floor(i / v.w) * cs, cs, v.alive ? COLORS[c] : '#475569');
  }
  if (v.piece) {
    const ghost = { ...v.piece, y: v.ghostY };
    for (const [x, y] of shapeCells(ghost)) if (y >= 0) block(ctx, x * cs, y * cs, cs, COLORS[v.piece.k + 1], 0.18);
    for (const [x, y] of shapeCells(v.piece)) if (y >= 0) block(ctx, x * cs, y * cs, cs, COLORS[v.piece.k + 1]);
  }
  // side panel
  const px = bw + cs * 0.5;
  ctx.fillStyle = '#94a3b8';
  ctx.font = `${Math.max(8, cs * 0.55)}px ui-sans-serif, system-ui`;
  ctx.fillText('NEXT', px, cs * 0.9);
  const nc = cs * 0.7;
  for (const [x, y] of shapeCells({ k: v.next, r: 0, x: 0, y: 0 })) block(ctx, px + x * nc, cs * 1.4 + y * nc, nc, COLORS[v.next + 1]);
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('LINES', px, cs * 5);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = `bold ${Math.max(9, cs * 0.8)}px ui-sans-serif, system-ui`;
  ctx.fillText(String(v.lines), px, cs * 6);
  ctx.fillStyle = '#94a3b8';
  ctx.font = `${Math.max(8, cs * 0.55)}px ui-sans-serif, system-ui`;
  ctx.fillText('LEVEL', px, cs * 7.5);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = `bold ${Math.max(9, cs * 0.8)}px ui-sans-serif, system-ui`;
  ctx.fillText(String(v.level + 1), px, cs * 8.5);
  if (!v.alive) {
    ctx.fillStyle = 'rgba(244,63,94,0.15)';
    ctx.fillRect(0, 0, bw, h);
  }
}

const cfg: LiveGameConfig<unknown, StackInput, StackView> = {
  engine: stackfallEngine as never,
  render,
  aspect: (COLS + SIDE) / 20,
  keys: (e) => (e.key in KEYS ? { a: KEYS[e.key] } : null),
  repeatKeys: ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'a', 'A', 'd', 'D', 's', 'S'],
  swipe: (d) => ({ a: d === 1 ? 'R' : d === 3 ? 'L' : d === 2 ? 'HD' : 'CW' }),
  tap: () => ({ a: 'CW' }),
  hint: '←→ move · ↑/X rotate · Z rotate back · ↓ soft drop · Space hard drop · touch: tap rotate, swipe move/drop',
};

export default function StackfallGame({ m }: GameViewProps) {
  return <LiveGame m={m} cfg={cfg} />;
}
