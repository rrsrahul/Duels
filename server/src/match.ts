import type {
  GameId,
  MatchFoundPayload,
  MatchOverPayload,
  MatchPhase,
  MatchResumePayload,
  OverReason,
  RematchStatusPayload,
  Seat,
  ServerToClientEvents,
} from '@duels/shared';
import { randomBytes, randomUUID } from 'node:crypto';
import type { GameSession, SessionCtx, SessionFactory } from './games/types';
import type { Player } from './players';

export interface MatchTimings {
  countdownSeconds: number;
  disconnectGraceMs: number;
  maxMatchMs: number;
}

/** Minimal emitter so Match is testable without a real Socket.IO server. */
export type Emit = <E extends keyof ServerToClientEvents>(
  playerId: string,
  event: E,
  ...args: Parameters<ServerToClientEvents[E]>
) => void;

interface SeatState {
  player: Player;
  connected: boolean;
  graceTimer?: NodeJS.Timeout;
  wantsRematch: boolean;
  left: boolean;
  notifiedFinished: boolean;
}

export interface MatchHooks {
  onRematch(match: Match): void;
  onDisposed(match: Match): void;
}

export const newSeed = () => randomBytes(4).readUInt32LE(0);

/**
 * Game-agnostic match lifecycle: found -> countdown -> playing -> over -> rematch.
 * Everything game-specific lives in the GameSession.
 */
export class Match {
  readonly id = randomUUID();
  readonly seats: [SeatState, SeatState];
  readonly session: GameSession;
  phase: MatchPhase = 'countdown';
  countdown: number;
  startedAt: number | null = null;
  private over: MatchOverPayload[] | null = null;
  private timers: NodeJS.Timeout[] = [];

  constructor(
    readonly game: GameId,
    readonly variant: string,
    factory: SessionFactory,
    a: Player,
    b: Player,
    private readonly emit: Emit,
    private readonly hooks: MatchHooks,
    private readonly t: MatchTimings,
    readonly seed: number = newSeed(),
    private readonly now: () => number = Date.now,
  ) {
    const seat = (player: Player): SeatState => ({
      player,
      connected: player.socketId !== null,
      wantsRematch: false,
      left: false,
      notifiedFinished: false,
    });
    this.seats = [seat(a), seat(b)];
    this.countdown = t.countdownSeconds;
    this.session = factory(variant, seed, this.ctx());
  }

  private ctx(): SessionCtx {
    const id = (s: Seat) => this.seats[s].player.id;
    return {
      now: () => this.now(),
      startedAt: () => this.startedAt ?? 0,
      sendStart: (s, data) => this.emit(id(s), 'game:start', { startedAt: this.startedAt!, serverNow: this.now(), data }),
      sendUpdate: (s, data) => this.emit(id(s), 'game:update', data),
      sendOpponentView: (s, data) => this.emit(id(s), 'opponent:view', data),
      finished: (s) => {
        if (this.phase !== 'playing') return;
        const st = this.seats[s];
        if (!st.notifiedFinished) {
          st.notifiedFinished = true;
          this.emit(id((1 - s) as Seat), 'opponent:finished', this.session.result(s));
        }
        this.evaluate();
      },
      changed: () => this.evaluate(),
      end: (w, reason) => this.end(w, reason),
    };
  }

  // ---- lifecycle ---------------------------------------------------------

  begin(): void {
    this.seats.forEach((s) => {
      s.player.matchId = this.id;
    });
    this.seats.forEach((s, i) => this.emit(s.player.id, 'match:found', this.foundPayload(i as Seat)));
    this.tick();
  }

  private tick(): void {
    if (this.countdown <= 0) return this.start();
    for (const s of this.seats) this.emit(s.player.id, 'match:countdown', { n: this.countdown });
    this.timers.push(
      setTimeout(() => {
        this.countdown--;
        this.tick();
      }, 1000),
    );
  }

  private start(): void {
    this.phase = 'playing';
    this.startedAt = this.now();
    this.session.start();
    this.timers.push(setTimeout(() => this.timeout(), this.t.maxMatchMs));
  }

  private timeout(): void {
    if (this.phase !== 'playing') return;
    const [a, b] = [0, 1].map((i) => this.session.result(i as Seat));
    if (a.score === b.score) this.end('draw', 'timeout');
    else this.end(a.score > b.score ? 0 : 1, 'timeout');
  }

  // ---- gameplay ----------------------------------------------------------

  seatIndex(playerId: string): Seat | -1 {
    return this.seats[0].player.id === playerId ? 0 : this.seats[1].player.id === playerId ? 1 : -1;
  }

  input(playerId: string, data: unknown): void {
    const i = this.seatIndex(playerId);
    if (i === -1 || this.phase !== 'playing') return;
    this.session.input(i, data);
  }

  private evaluate(): void {
    if (this.phase !== 'playing') return;
    const d = this.session.decide();
    if (!d.decided) return;
    this.end(d.winner === 'draw' ? 'draw' : d.winner === 'a' ? 0 : 1, d.reason);
  }

  private end(winner: Seat | 'draw', reason: OverReason): void {
    if (this.phase === 'over') return;
    this.phase = 'over';
    this.clearTimers();
    const results = [this.session.result(0), this.session.result(1)];
    const reveal = this.session.reveal();
    this.session.dispose();
    this.over = this.seats.map((_, i) => ({
      winner: winner === 'draw' ? 'draw' : winner === i ? 'you' : 'opponent',
      reason,
      you: results[i],
      opponent: results[1 - i],
      reveal,
    }));
    this.seats.forEach((s, i) => this.emit(s.player.id, 'match:over', this.over![i]));
    // Don't keep finished matches around forever if nobody leaves.
    this.timers.push(setTimeout(() => this.seats.forEach((s) => this.leave(s.player.id)), 10 * 60_000));
  }

  // ---- connection handling ------------------------------------------------

  disconnected(playerId: string): void {
    const i = this.seatIndex(playerId);
    if (i === -1) return;
    const s = this.seats[i];
    if (s.left) return;
    s.connected = false;
    if (s.graceTimer) clearTimeout(s.graceTimer);
    s.graceTimer = setTimeout(() => {
      s.graceTimer = undefined;
      if (this.phase !== 'over') {
        this.forfeit(i, 'disconnect');
        s.player.pendingOver = this.over![i];
      }
      // Free the seat so the opponent isn't stuck waiting on a rematch.
      this.leave(playerId);
    }, this.t.disconnectGraceMs);
    if (this.phase !== 'over') this.emit(this.seats[1 - i].player.id, 'opponent:connection', { connected: false, graceMs: this.t.disconnectGraceMs });
  }

  reconnected(playerId: string): void {
    const i = this.seatIndex(playerId);
    if (i === -1) return;
    const s = this.seats[i];
    if (s.left) return;
    s.connected = true;
    if (s.graceTimer) clearTimeout(s.graceTimer);
    s.graceTimer = undefined;
    this.emit(playerId, 'match:resume', this.resumePayload(i));
    if (this.phase !== 'over') this.emit(this.seats[1 - i].player.id, 'opponent:connection', { connected: true });
  }

  private forfeit(i: Seat, reason: 'disconnect' | 'forfeit'): void {
    if (this.phase === 'over') return;
    if (this.phase === 'playing') this.session.forfeit(i);
    this.end((1 - i) as Seat, reason);
  }

  leave(playerId: string): void {
    const i = this.seatIndex(playerId);
    if (i === -1) return;
    const s = this.seats[i];
    if (s.left) return;
    if (this.phase !== 'over') this.forfeit(i, 'forfeit');
    s.left = true;
    s.wantsRematch = false;
    if (s.graceTimer) clearTimeout(s.graceTimer);
    if (s.player.matchId === this.id) s.player.matchId = null;
    const o = this.seats[1 - i];
    if (!o.left) this.emit(o.player.id, 'rematch:status', this.rematchStatus((1 - i) as Seat));
    if (this.seats.every((x) => x.left)) this.dispose();
  }

  requestRematch(playerId: string): void {
    const i = this.seatIndex(playerId);
    if (i === -1 || this.phase !== 'over' || this.seats[i].left) return;
    const o = this.seats[1 - i];
    if (o.left) return this.emit(playerId, 'rematch:status', this.rematchStatus(i));
    this.seats[i].wantsRematch = true;
    this.seats.forEach((x, k) => this.emit(x.player.id, 'rematch:status', this.rematchStatus(k as Seat)));
    if (o.wantsRematch) {
      for (const x of this.seats) {
        x.left = true;
        if (x.graceTimer) clearTimeout(x.graceTimer);
      }
      this.hooks.onRematch(this);
      this.dispose();
    }
  }

  private disposed = false;
  private dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearTimers();
    if (this.phase !== 'over') this.session.dispose();
    for (const s of this.seats) if (s.graceTimer) clearTimeout(s.graceTimer);
    this.hooks.onDisposed(this);
  }

  private clearTimers(): void {
    this.timers.forEach(clearTimeout);
    this.timers = [];
  }

  // ---- payloads -----------------------------------------------------------

  private foundPayload(i: Seat): MatchFoundPayload {
    return {
      matchId: this.id,
      game: this.game,
      variant: this.variant,
      seat: i,
      opponent: { name: this.seats[1 - i].player.name },
      serverNow: this.now(),
      info: this.session.info(),
    };
  }

  private rematchStatus(i: Seat): RematchStatusPayload {
    const o = this.seats[1 - i];
    return { you: this.seats[i].wantsRematch, opponent: o.wantsRematch, opponentLeft: o.left };
  }

  private resumePayload(i: Seat): MatchResumePayload {
    const o = this.seats[1 - i];
    const oppResult = this.session.result((1 - i) as Seat);
    return {
      match: this.foundPayload(i),
      phase: this.phase,
      startedAt: this.startedAt ?? undefined,
      countdown: this.phase === 'countdown' ? this.countdown : undefined,
      data: this.phase === 'countdown' ? undefined : this.session.resume(i),
      you: this.session.result(i),
      opponentFinished: this.phase !== 'countdown' && oppResult.outcome !== 'playing' ? oppResult : undefined,
      opponentConnected: o.connected,
      over: this.over?.[i],
      rematch: this.phase === 'over' ? this.rematchStatus(i) : undefined,
    };
  }
}
