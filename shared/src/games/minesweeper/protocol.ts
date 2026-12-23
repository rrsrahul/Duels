import type { Cell, PlayerStatus } from './game';

export interface Point {
  x: number;
  y: number;
}

/** Client -> server. Flags stay client-side; a chord lists the flags it relies on. */
export type MsInput = { action: 'reveal'; x: number; y: number } | { action: 'chord'; x: number; y: number; flags: Point[] };

/** match:found info */
export interface MsInfo {
  width: number;
  height: number;
  mines: number;
}

/** game:start data: the shared pre-revealed opening. */
export interface MsStart {
  revealed: Cell[];
}

/** game:update data (only your own cells). */
export interface MsUpdate {
  revealed: Cell[];
  status: PlayerStatus;
  hit?: Point;
  revealedCount: number;
}

/** match:resume data */
export interface MsResume {
  revealed: Cell[];
  status: PlayerStatus;
  hit?: Point;
  revealedCount: number;
}

/** match:over reveal */
export interface MsReveal {
  mines: Point[];
}

export function parseMsInput(p: unknown): MsInput | null {
  if (!p || typeof p !== 'object') return null;
  const o = p as Record<string, unknown>;
  const int = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 256;
  if (!int(o.x) || !int(o.y)) return null;
  if (o.action === 'reveal') return { action: 'reveal', x: o.x as number, y: o.y as number };
  if (o.action === 'chord') {
    if (!Array.isArray(o.flags) || o.flags.length > 8) return null;
    const flags: Point[] = [];
    for (const f of o.flags) {
      const r = f as Record<string, unknown>;
      if (!f || typeof f !== 'object' || !int(r.x) || !int(r.y)) return null;
      flags.push({ x: r.x as number, y: r.y as number });
    }
    return { action: 'chord', x: o.x as number, y: o.y as number, flags };
  }
  return null;
}
