import type { KeyValueStore, QueueStore, Room, RoomStore } from './types';

export class MemoryQueueStore implements QueueStore {
  private queues = new Map<string, string[]>();
  private index = new Map<string, string>();

  enqueue(key: string, playerId: string): void {
    this.remove(playerId);
    const q = this.queues.get(key) ?? [];
    q.push(playerId);
    this.queues.set(key, q);
    this.index.set(playerId, key);
  }

  remove(playerId: string): void {
    const d = this.index.get(playerId);
    if (!d) return;
    this.index.delete(playerId);
    const q = this.queues.get(d);
    if (q) this.queues.set(d, q.filter((id) => id !== playerId));
  }

  popPair(key: string): [string, string] | null {
    const q = this.queues.get(key);
    if (!q || q.length < 2) return null;
    const a = q.shift()!;
    const b = q.shift()!;
    this.index.delete(a);
    this.index.delete(b);
    return [a, b];
  }

  queuedFor(playerId: string): string | undefined {
    return this.index.get(playerId);
  }
}

export class MemoryRoomStore implements RoomStore {
  private rooms = new Map<string, Room>();
  create(room: Room): void {
    this.rooms.set(room.code, room);
  }
  get(code: string): Room | undefined {
    return this.rooms.get(code);
  }
  delete(code: string): void {
    this.rooms.delete(code);
  }
  byHost(playerId: string): Room | undefined {
    for (const r of this.rooms.values()) if (r.hostId === playerId) return r;
    return undefined;
  }
}

export class MemoryStore<T> implements KeyValueStore<T> {
  private m = new Map<string, T>();
  get(id: string) {
    return this.m.get(id);
  }
  set(id: string, v: T) {
    this.m.set(id, v);
  }
  delete(id: string) {
    this.m.delete(id);
  }
  size() {
    return this.m.size;
  }
}
