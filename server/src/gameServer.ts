import {
  GAMES,
  isGameId,
  isVariant,
  type ClientToServerEvents,
  type ErrorCode,
  type GameId,
  type QueueKey,
  type ServerToClientEvents,
  type SocketAuth,
} from '@duels/shared';
import { randomInt } from 'node:crypto';
import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { config as defaultConfig } from './config';
import { SESSIONS } from './games';
import { Match, type Emit, type MatchTimings } from './match';
import { PlayerRegistry, playerRoom, sanitizeName, type Player } from './players';
import { TokenBucket } from './rateLimit';
import { MemoryQueueStore, MemoryRoomStore, MemoryStore } from './store/memory';
import type { KeyValueStore, QueueStore, RoomStore } from './store/types';

type IO = Server<ClientToServerEvents, ServerToClientEvents>;
type Sock = Socket<ClientToServerEvents, ServerToClientEvents>;

export interface GameServerOptions {
  timings?: Partial<MatchTimings>;
  corsOrigin?: string[];
  queues?: QueueStore;
  rooms?: RoomStore;
  matches?: KeyValueStore<Match>;
}

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_RE = /^[A-Z0-9]{5}$/;

const queueKey = (k: QueueKey) => `${k.game}:${k.variant}`;

/** Validate a {game, variant} payload against the catalog and the implemented sessions. */
function parseKey(p: unknown): QueueKey | null {
  const o = (p ?? {}) as Record<string, unknown>;
  if (!isGameId(o.game) || !SESSIONS[o.game] || !GAMES[o.game].available) return null;
  if (!isVariant(o.game, o.variant)) return null;
  return { game: o.game, variant: o.variant };
}

export function createGameServer(http: HttpServer, opts: GameServerOptions = {}) {
  const timings: MatchTimings = {
    countdownSeconds: defaultConfig.countdownSeconds,
    disconnectGraceMs: defaultConfig.disconnectGraceMs,
    maxMatchMs: defaultConfig.maxMatchMs,
    ...opts.timings,
  };
  const io: IO = new Server(http, {
    cors: opts.corsOrigin?.length ? { origin: opts.corsOrigin } : undefined,
    maxHttpBufferSize: 16 * 1024,
    pingInterval: 5000,
    pingTimeout: 5000,
  });

  const players = new PlayerRegistry();
  const queues = opts.queues ?? new MemoryQueueStore();
  const rooms = opts.rooms ?? new MemoryRoomStore();
  const matches = opts.matches ?? new MemoryStore<Match>();

  const emit: Emit = (playerId, event, ...args) => {
    io.to(playerRoom(playerId)).emit(event, ...args);
  };

  const hooks = {
    onRematch(m: Match) {
      const [a, b] = m.seats.map((s) => s.player);
      startMatch(m.game, m.variant, b, a); // swap seats so turn games alternate who starts
    },
    onDisposed(m: Match) {
      matches.delete(m.id);
      for (const s of m.seats) {
        if (s.player.matchId === m.id) s.player.matchId = null;
        if (s.player.socketId === null && s.player.matchId === null) scheduleForget(s.player);
      }
    },
  };

  function startMatch(game: GameId, variant: string, a: Player, b: Player): Match {
    const m = new Match(game, variant, SESSIONS[game]!, a, b, emit, hooks, timings);
    matches.set(m.id, m);
    m.begin();
    return m;
  }

  function currentMatch(p: Player): Match | undefined {
    return p.matchId ? matches.get(p.matchId) : undefined;
  }

  function scheduleForget(p: Player) {
    if (p.cleanupTimer) clearTimeout(p.cleanupTimer);
    p.cleanupTimer = setTimeout(() => {
      if (p.socketId === null && p.matchId === null) players.forget(p);
    }, 5 * 60_000);
  }

  /** Clear queue/room/finished-match state so the player can start something new. */
  function freeUp(p: Player, sock: Sock): boolean {
    const m = currentMatch(p);
    if (m && m.phase !== 'over') {
      sendError(sock, 'busy', 'You are already in a match.');
      return false;
    }
    if (m) m.leave(p.id);
    queues.remove(p.id);
    const r = rooms.byHost(p.id);
    if (r) rooms.delete(r.code);
    return true;
  }

  const lastError = new WeakMap<Sock, number>();
  function sendError(sock: Sock, code: ErrorCode, message: string) {
    // Throttle error spam (mostly for rate limiting).
    const now = Date.now();
    if (code === 'rate_limited' && now - (lastError.get(sock) ?? 0) < 1000) return;
    lastError.set(sock, now);
    sock.emit('error:msg', { code, message });
  }

  function newRoomCode(): string {
    for (;;) {
      let c = '';
      for (let i = 0; i < 5; i++) c += ROOM_ALPHABET[randomInt(ROOM_ALPHABET.length)];
      if (!rooms.get(c)) return c;
    }
  }

  io.on('connection', (sock: Sock) => {
    const auth = (sock.handshake.auth ?? {}) as Partial<SocketAuth>;
    const { player: p, resumed } = players.connect(auth.token, auth.name, sock.id);
    sock.join(playerRoom(p.id));
    sock.emit('session', { playerId: p.id, name: p.name, token: p.token });
    if (resumed) {
      const m = currentMatch(p);
      if (m) m.reconnected(p.id);
      else if (p.pendingOver) sock.emit('match:over', p.pendingOver);
    }
    p.pendingOver = undefined;

    const actionBucket = new TokenBucket(defaultConfig.rateLimit.actionBurst, defaultConfig.rateLimit.actionPerSec);
    const otherBucket = new TokenBucket(defaultConfig.rateLimit.otherBurst, defaultConfig.rateLimit.otherPerSec);
    const limited = (bucket: TokenBucket) => {
      if (bucket.take()) return false;
      sendError(sock, 'rate_limited', 'Slow down.');
      return true;
    };

    sock.on('player:name', (payload) => {
      if (limited(otherBucket)) return;
      const n = sanitizeName(payload?.name);
      if (n) p.name = n;
    });

    sock.on('queue:join', (payload) => {
      if (limited(otherBucket)) return;
      const k = parseKey(payload);
      if (!k) return sendError(sock, 'bad_request', 'Unknown game.');
      if (!freeUp(p, sock)) return;
      const key = queueKey(k);
      queues.enqueue(key, p.id);
      sock.emit('queue:waiting', k);
      const pair = queues.popPair(key);
      if (pair) {
        const [a, b] = pair.map((id) => players.get(id));
        if (a && b) startMatch(k.game, k.variant, a, b);
        else for (const x of [a, b]) if (x) queues.enqueue(key, x.id);
      }
    });

    sock.on('queue:leave', () => {
      if (limited(otherBucket)) return;
      queues.remove(p.id);
    });

    sock.on('room:create', (payload, ack) => {
      if (typeof ack !== 'function' || limited(otherBucket)) return;
      const k = parseKey(payload);
      if (!k) return ack({ ok: false, error: 'Unknown game.' });
      if (!freeUp(p, sock)) return ack({ ok: false, error: 'You are already in a match.' });
      const code = newRoomCode();
      rooms.create({ code, game: k.game, variant: k.variant, hostId: p.id, createdAt: Date.now() });
      ack({ ok: true, code });
      sock.emit('room:waiting', { code, ...k });
    });

    sock.on('room:join', (payload, ack) => {
      if (typeof ack !== 'function' || limited(otherBucket)) return;
      const code = typeof payload?.code === 'string' ? payload.code.trim().toUpperCase() : '';
      if (!ROOM_CODE_RE.test(code)) return ack({ ok: false, error: 'Invalid room code.' });
      const room = rooms.get(code);
      if (!room) return ack({ ok: false, error: 'Room not found.' });
      if (room.hostId === p.id) return ack({ ok: false, error: 'That is your own room.' });
      const host = players.get(room.hostId);
      if (!host || host.socketId === null) {
        rooms.delete(code);
        return ack({ ok: false, error: 'Room not found.' });
      }
      if (!freeUp(p, sock)) return ack({ ok: false, error: 'You are already in a match.' });
      rooms.delete(code);
      queues.remove(host.id);
      ack({ ok: true });
      startMatch(room.game, room.variant, host, p);
    });

    sock.on('room:leave', () => {
      if (limited(otherBucket)) return;
      const r = rooms.byHost(p.id);
      if (r) rooms.delete(r.code);
    });

    sock.on('game:input', (payload) => {
      if (limited(actionBucket)) return;
      const m = currentMatch(p);
      if (!m) return sendError(sock, 'not_in_match', 'Not in a match.');
      m.input(p.id, payload);
    });

    sock.on('rematch:request', () => {
      if (limited(otherBucket)) return;
      currentMatch(p)?.requestRematch(p.id);
    });

    sock.on('match:leave', () => {
      if (limited(otherBucket)) return;
      currentMatch(p)?.leave(p.id);
    });

    sock.on('disconnect', () => {
      if (p.socketId !== sock.id) return;
      p.socketId = null;
      queues.remove(p.id);
      const r = rooms.byHost(p.id);
      if (r) rooms.delete(r.code);
      const m = currentMatch(p);
      if (m) m.disconnected(p.id);
      else scheduleForget(p);
    });
  });

  return { io, players, queues, rooms, matches };
}
