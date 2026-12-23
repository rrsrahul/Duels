import { randomBytes, randomUUID } from 'node:crypto';

export interface Player {
  id: string;
  token: string;
  name: string;
  /** Currently bound socket id, if connected. */
  socketId: string | null;
  matchId: string | null;
  /** Result of a match this player was removed from while offline; delivered on reconnect. */
  pendingOver?: import("@duels/shared").MatchOverPayload;
  /** Grace timer when disconnected outside of a match (cleanup). */
  cleanupTimer?: NodeJS.Timeout;
}

export const playerRoom = (playerId: string) => `p:${playerId}`;

export function sanitizeName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 16);
  return s.length ? s : null;
}

const newToken = () => randomBytes(18).toString('base64url');

export class PlayerRegistry {
  private byToken = new Map<string, Player>();
  private byId = new Map<string, Player>();

  /**
   * Resolve the player for an incoming connection. A known token that is
   * already bound to a live socket (e.g. a duplicated tab) gets a fresh
   * identity instead of hijacking the first one.
   */
  connect(token: unknown, name: unknown, socketId: string): { player: Player; resumed: boolean } {
    let p = typeof token === 'string' && token.length >= 16 && token.length <= 64 ? this.byToken.get(token) : undefined;
    let resumed = false;
    if (p && p.socketId === null) {
      resumed = true;
    } else {
      const id = randomUUID();
      p = {
        id,
        token: newToken(),
        name: sanitizeName(name) ?? `Player-${id.slice(0, 4).toUpperCase()}`,
        socketId: null,
        matchId: null,
      };
      this.byToken.set(p.token, p);
      this.byId.set(p.id, p);
    }
    const n = sanitizeName(name);
    if (n) p.name = n;
    if (p.cleanupTimer) clearTimeout(p.cleanupTimer);
    p.cleanupTimer = undefined;
    p.socketId = socketId;
    return { player: p, resumed };
  }

  get(id: string): Player | undefined {
    return this.byId.get(id);
  }

  forget(p: Player): void {
    this.byToken.delete(p.token);
    this.byId.delete(p.id);
  }
}
