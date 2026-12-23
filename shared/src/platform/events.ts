import type { DuelResult, GameId, OverReason, Seat, Winner } from './types';

export type MatchPhase = 'countdown' | 'playing' | 'over';

export interface MatchFoundPayload {
  matchId: string;
  game: GameId;
  variant: string;
  seat: Seat;
  opponent: { name: string };
  serverNow: number;
  /** Game-specific static info (e.g. Minesweeper board size). */
  info: unknown;
}

export interface GameStartPayload {
  startedAt: number;
  serverNow: number;
  /** Game-specific. */
  data: unknown;
}

export interface MatchOverPayload {
  winner: Winner;
  reason: OverReason;
  you: DuelResult;
  opponent: DuelResult;
  /** Game-specific final reveal (e.g. mine positions), sent only once the match is over. */
  reveal?: unknown;
}

export interface RematchStatusPayload {
  you: boolean;
  opponent: boolean;
  opponentLeft: boolean;
}

export interface MatchResumePayload {
  match: MatchFoundPayload;
  phase: MatchPhase;
  startedAt?: number;
  countdown?: number;
  /** Game-specific snapshot of your own state. */
  data?: unknown;
  you: DuelResult;
  opponentFinished?: DuelResult;
  opponentConnected: boolean;
  over?: MatchOverPayload;
  rematch?: RematchStatusPayload;
}

export type ErrorCode = 'rate_limited' | 'bad_request' | 'room_not_found' | 'room_full' | 'busy' | 'not_in_match';

export type Ack<T = object> = (res: ({ ok: true } & T) | { ok: false; error: string }) => void;

export interface QueueKey {
  game: GameId;
  variant: string;
}

export interface ClientToServerEvents {
  'player:name': (p: { name: string }) => void;
  'queue:join': (p: QueueKey) => void;
  'queue:leave': () => void;
  'room:create': (p: QueueKey, ack: Ack<{ code: string }>) => void;
  'room:join': (p: { code: string }, ack: Ack) => void;
  'room:leave': () => void;
  /** Game-specific input payload; validated by the game's server session. */
  'game:input': (p: unknown) => void;
  'rematch:request': () => void;
  'match:leave': () => void;
}

export interface ServerToClientEvents {
  /** token: store it and send it back in `auth` to resume this identity after a reconnect. */
  session: (p: { playerId: string; name: string; token: string }) => void;
  'queue:waiting': (p: QueueKey) => void;
  'room:waiting': (p: QueueKey & { code: string }) => void;
  'match:found': (p: MatchFoundPayload) => void;
  'match:countdown': (p: { n: number }) => void;
  'game:start': (p: GameStartPayload) => void;
  /** Game-specific update about your own game (or the shared board in turn games). */
  'game:update': (p: unknown) => void;
  /** Live games: the opponent's screen. */
  'opponent:view': (p: unknown) => void;
  'opponent:finished': (p: DuelResult) => void;
  'opponent:connection': (p: { connected: boolean; graceMs?: number }) => void;
  'match:over': (p: MatchOverPayload) => void;
  'match:resume': (p: MatchResumePayload) => void;
  'rematch:status': (p: RematchStatusPayload) => void;
  'error:msg': (p: { code: ErrorCode; message: string }) => void;
}

export interface SocketAuth {
  token: string;
  name?: string;
}
