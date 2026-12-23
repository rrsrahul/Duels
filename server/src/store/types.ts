import type { GameId } from '@duels/shared';

/**
 * Storage seams. Everything is in-memory today; each interface is small
 * enough to back with Redis later (lists for queues, hashes for rooms).
 * Matches hold live timers and game state, so a Redis setup would keep match
 * ownership on one node (sticky sessions or a match->node map) and persist
 * only snapshots.
 */
export interface QueueStore {
  /** key = `${game}:${variant}` */
  enqueue(key: string, playerId: string): void;
  remove(playerId: string): void;
  /** Pop the two longest-waiting players for a key, if available. */
  popPair(key: string): [string, string] | null;
  queuedFor(playerId: string): string | undefined;
}

export interface Room {
  code: string;
  game: GameId;
  variant: string;
  hostId: string;
  createdAt: number;
}

export interface RoomStore {
  create(room: Room): void;
  get(code: string): Room | undefined;
  delete(code: string): void;
  byHost(playerId: string): Room | undefined;
}

export interface KeyValueStore<T> {
  get(id: string): T | undefined;
  set(id: string, value: T): void;
  delete(id: string): void;
  size(): number;
}
