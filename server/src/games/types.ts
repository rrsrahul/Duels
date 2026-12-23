import type { Decision, DuelResult, GameId, OverReason, Seat } from '@duels/shared';

/** What a game session can ask of its match. `seat` is always the recipient/subject. */
export interface SessionCtx {
  now(): number;
  startedAt(): number;
  sendStart(seat: Seat, data: unknown): void;
  sendUpdate(seat: Seat, data: unknown): void;
  sendOpponentView(seat: Seat, data: unknown): void;
  /** A player's run just ended: notify the opponent and re-evaluate the match. */
  finished(seat: Seat): void;
  /** Something changed that might decide the match (e.g. a score went up). */
  changed(): void;
  /** End the match directly (turn games). */
  end(winner: Seat | 'draw', reason: OverReason): void;
}

/** Server side of one game inside one match. Created per match, discarded with it. */
export interface GameSession {
  /** Static info sent with match:found. */
  info(): unknown;
  /** Countdown finished: initialise and send game:start to both seats. */
  start(): void;
  /** Validated by the session; ignore anything invalid. */
  input(seat: Seat, data: unknown): void;
  result(seat: Seat): DuelResult;
  decide(): Decision;
  /** Snapshot for a reconnecting player. */
  resume(seat: Seat): unknown;
  /** Data revealed to both once the match is over. */
  reveal(): unknown;
  /** Stamp the end of a run for a forfeiting/disconnected player. */
  forfeit(seat: Seat): void;
  dispose(): void;
}

export type SessionFactory = (variant: string, seed: number, ctx: SessionCtx) => GameSession;

export type SessionRegistry = Partial<Record<GameId, SessionFactory>>;
