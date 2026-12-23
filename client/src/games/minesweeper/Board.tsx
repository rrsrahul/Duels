import type { Point } from '@duels/shared';
import { memo, useEffect, useRef, useState } from 'react';

export const HIDDEN = -1;
const NUM_COLORS = ['', 'text-sky-400', 'text-emerald-400', 'text-rose-400', 'text-violet-400', 'text-amber-400', 'text-cyan-300', 'text-slate-200', 'text-slate-400'];
const LONG_PRESS_MS = 350;
const MOVE_TOLERANCE = 10;

interface Props {
  width: number;
  height: number;
  /** HIDDEN or 0-8 per cell. */
  cells: Int8Array;
  flags: Uint8Array;
  interactive: boolean;
  /** Present once the match is over. */
  mines?: Set<number>;
  hitIdx: number;
  flagMode: boolean;
  onReveal(x: number, y: number): void;
  onChord(x: number, y: number, flags: Point[]): void;
  onFlag(x: number, y: number): void;
}

function useCellSize(cols: number) {
  const calc = () => {
    const avail = Math.min(window.innerWidth - 24, 1100);
    return Math.max(26, Math.min(40, Math.floor(avail / cols)));
  };
  const [size, setSize] = useState(calc);
  useEffect(() => {
    const on = () => setSize(calc());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cols]);
  return size;
}

interface Press {
  x: number;
  y: number;
  pointerId: number;
  startX: number;
  startY: number;
  timer?: number;
  fired: boolean;
  touch: boolean;
}

export const Board = memo(function Board(p: Props) {
  const { width, height, cells, flags, interactive, mines, hitIdx, flagMode } = p;
  const size = useCellSize(width);
  const press = useRef<Press | null>(null);
  const lastPointer = useRef<string>('mouse');

  const cellAt = (e: { target: EventTarget | null }): Point | null => {
    const el = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-x]');
    if (!el) return null;
    return { x: Number(el.dataset.x), y: Number(el.dataset.y) };
  };

  const tryChord = (x: number, y: number) => {
    const n = cells[y * width + x];
    if (n <= 0) return;
    const fl: Point[] = [];
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if ((dx || dy) && nx >= 0 && ny >= 0 && nx < width && ny < height && flags[ny * width + nx]) fl.push({ x: nx, y: ny });
      }
    if (fl.length === n) p.onChord(x, y, fl);
  };

  const primary = ({ x, y }: Point) => {
    const i = y * width + x;
    if (cells[i] !== HIDDEN) return tryChord(x, y);
    if (flagMode) return p.onFlag(x, y);
    if (!flags[i]) p.onReveal(x, y);
  };

  const secondary = ({ x, y }: Point) => {
    if (cells[y * width + x] !== HIDDEN) return tryChord(x, y);
    p.onFlag(x, y);
  };

  const cancel = () => {
    if (press.current?.timer) window.clearTimeout(press.current.timer);
    press.current = null;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    lastPointer.current = e.pointerType;
    if (!interactive) return;
    const c = cellAt(e);
    if (!c) return;
    if (e.pointerType === 'mouse') {
      if (e.button === 1) {
        e.preventDefault();
        tryChord(c.x, c.y);
      } else if (e.button === 0) {
        press.current = { ...c, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, fired: false, touch: false };
      }
      return;
    }
    const pr: Press = { ...c, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, fired: false, touch: true };
    pr.timer = window.setTimeout(() => {
      pr.fired = true;
      navigator.vibrate?.(15);
      secondary(c);
    }, LONG_PRESS_MS);
    press.current = pr;
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const pr = press.current;
    if (!pr || pr.pointerId !== e.pointerId) return;
    if (Math.hypot(e.clientX - pr.startX, e.clientY - pr.startY) > MOVE_TOLERANCE) cancel();
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const pr = press.current;
    if (!pr || pr.pointerId !== e.pointerId) return;
    cancel();
    if (pr.fired) return;
    if (!pr.touch) {
      const c = cellAt(e);
      if (!c || c.x !== pr.x || c.y !== pr.y) return;
    }
    primary(pr);
  };

  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (lastPointer.current !== 'mouse' || !interactive) return;
    const c = cellAt(e);
    if (c) secondary(c);
  };

  const out = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const v = cells[i];
      const flagged = flags[i] === 1;
      const isMine = mines?.has(i) ?? false;
      let cls = 'board-cell flex items-center justify-center font-bold leading-none ';
      let content: React.ReactNode = null;
      if (v !== HIDDEN) {
        cls += 'bg-slate-800/80 ' + NUM_COLORS[v];
        content = v > 0 ? v : null;
      } else if (i === hitIdx) {
        cls += 'bg-rose-600';
        content = '💥';
      } else if (mines && isMine && !flagged) {
        cls += 'bg-slate-700';
        content = '💣';
      } else if (mines && flagged && !isMine) {
        cls += 'bg-slate-600 relative';
        content = (
          <span className="relative">
            🚩<span className="absolute inset-0 flex items-center justify-center text-rose-500">✕</span>
          </span>
        );
      } else {
        cls += 'bg-slate-600 shadow-[inset_0_-3px_0_rgba(0,0,0,0.25),inset_0_2px_0_rgba(255,255,255,0.12)] ';
        if (interactive) cls += 'hover:bg-slate-500 active:bg-slate-500 cursor-pointer ';
        content = flagged ? '🚩' : null;
      }
      out.push(
        <div key={i} data-x={x} data-y={y} className={cls} style={{ fontSize: size * 0.55 }}>
          {content}
        </div>,
      );
    }
  }

  return (
    <div className="max-w-full overflow-auto rounded-xl border border-slate-700/60 bg-slate-900 p-2 shadow-2xl">
      <div
        role="grid"
        aria-label="Minesweeper board"
        className="grid gap-[2px]"
        style={{ gridTemplateColumns: `repeat(${width}, ${size}px)`, gridAutoRows: `${size}px`, touchAction: 'manipulation' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={cancel}
        onPointerLeave={(e) => e.pointerType === 'mouse' && cancel()}
        onContextMenu={onContextMenu}
        onAuxClick={(e) => e.preventDefault()}
      >
        {out}
      </div>
    </div>
  );
});
