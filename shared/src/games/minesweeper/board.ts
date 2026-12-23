import type { BoardConfig } from './difficulty';
import { mulberry32, randInt } from '../../rng';

export interface Board {
  width: number;
  height: number;
  mineCount: number;
  seed: number;
  /** 1 = mine, indexed y * width + x. */
  mines: Uint8Array;
  /** Adjacent mine count per cell (meaningless on mine cells). */
  adjacent: Uint8Array;
  /** Guaranteed zero cell revealed for both players at start. */
  start: { x: number; y: number };
}

export const idx = (b: { width: number }, x: number, y: number) => y * b.width + x;

export function inBounds(b: { width: number; height: number }, x: number, y: number): boolean {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < b.width && y < b.height;
}

export function neighbors(b: { width: number; height: number }, x: number, y: number): [number, number][] {
  const out: [number, number][] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (inBounds(b, nx, ny)) out.push([nx, ny]);
    }
  }
  return out;
}

export function validateConfig(c: BoardConfig): void {
  if (c.width < 3 || c.height < 3) throw new Error('Board must be at least 3x3');
  // The start cell's 3x3 neighbourhood (up to 9 cells) must stay mine-free.
  if (c.mines < 1 || c.mines > c.width * c.height - 9) throw new Error('Invalid mine count');
}

/**
 * Generate a board deterministically from a seed. A start cell is chosen
 * first (away from edges when possible) and its 3x3 neighbourhood is
 * excluded from mine placement, so it is always a zero cell.
 */
export function generateBoard(config: BoardConfig, seed: number): Board {
  validateConfig(config);
  const { width, height, mines: mineCount } = config;
  const rng = mulberry32(seed);

  const sx = width > 2 ? 1 + randInt(rng, width - 2) : randInt(rng, width);
  const sy = height > 2 ? 1 + randInt(rng, height - 2) : randInt(rng, height);

  const total = width * height;
  const forbidden = new Uint8Array(total);
  forbidden[sy * width + sx] = 1;
  for (const [nx, ny] of neighbors(config, sx, sy)) forbidden[ny * width + nx] = 1;

  const candidates: number[] = [];
  for (let i = 0; i < total; i++) if (!forbidden[i]) candidates.push(i);

  // Partial Fisher-Yates: first `mineCount` entries become mines.
  for (let i = 0; i < mineCount; i++) {
    const j = i + randInt(rng, candidates.length - i);
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  const mines = new Uint8Array(total);
  for (let i = 0; i < mineCount; i++) mines[candidates[i]] = 1;

  const adjacent = new Uint8Array(total);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let n = 0;
      for (const [nx, ny] of neighbors(config, x, y)) n += mines[ny * width + nx];
      adjacent[y * width + x] = n;
    }
  }

  return { width, height, mineCount, seed: seed >>> 0, mines, adjacent, start: { x: sx, y: sy } };
}

export function minePositions(b: Board): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < b.mines.length; i++) {
    if (b.mines[i]) out.push({ x: i % b.width, y: Math.floor(i / b.width) });
  }
  return out;
}
