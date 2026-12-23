import type { Board } from '../src';

/**
 * Build a board from an ASCII map: '*' = mine, '.' = safe.
 * start defaults to the first zero cell found.
 */
export function boardFrom(rows: string[], start?: { x: number; y: number }): Board {
  const height = rows.length;
  const width = rows[0].length;
  const mines = new Uint8Array(width * height);
  rows.forEach((r, y) => [...r].forEach((ch, x) => (mines[y * width + x] = ch === '*' ? 1 : 0)));
  const adjacent = new Uint8Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      let n = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < width && ny < height) n += mines[ny * width + nx];
        }
      adjacent[y * width + x] = n;
    }
  let s = start;
  if (!s) {
    for (let i = 0; i < mines.length && !s; i++) if (!mines[i] && !adjacent[i]) s = { x: i % width, y: Math.floor(i / width) };
  }
  const mineCount = mines.reduce((a, v) => a + v, 0);
  return { width, height, mineCount, seed: 0, mines, adjacent, start: s ?? { x: 0, y: 0 } };
}
