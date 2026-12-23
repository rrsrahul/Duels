import type {
  DuelResult,
  GameId,
  GameStartPayload,
  MatchFoundPayload,
  MatchOverPayload,
  MatchPhase,
  MatchResumePayload,
  QueueKey,
  RematchStatusPayload,
} from '@duels/shared';

/** Generic, game-agnostic match state. Game-specific state lives in each game's View. */
export interface MatchView {
  found: MatchFoundPayload;
  phase: MatchPhase;
  countdown: number | null;
  /** Server epoch ms. */
  startedAt: number | null;
  /** serverNow - Date.now(), for display/clock sync only. */
  clockOffset: number;
  /** game:start data (game-specific). */
  start?: unknown;
  /** match:resume data (game-specific), set when (re)joining mid-match. */
  resume?: { data?: unknown; you: DuelResult; at: number };
  opponentFinished?: DuelResult;
  opponentConnected: boolean;
  opponentGraceUntil?: number;
  over?: MatchOverPayload;
  rematch?: RematchStatusPayload;
}

export type Screen =
  | { kind: 'lobby' }
  | ({ kind: 'queue' } & QueueKey)
  | ({ kind: 'room'; code: string } & QueueKey)
  | { kind: 'match'; m: MatchView };

export interface State {
  connected: boolean;
  playerId: string | null;
  name: string;
  screen: Screen;
  toast: { id: number; text: string; tone: 'info' | 'warn' | 'error' } | null;
}

export type Action =
  | { type: 'connected'; value: boolean }
  | { type: 'session'; playerId: string; name: string }
  | { type: 'rename'; name: string }
  | { type: 'lobby' }
  | ({ type: 'queue' } & QueueKey)
  | ({ type: 'room'; code: string } & QueueKey)
  | { type: 'found'; p: MatchFoundPayload }
  | { type: 'countdown'; n: number }
  | { type: 'start'; p: GameStartPayload }
  | { type: 'opponentFinished'; p: DuelResult }
  | { type: 'opponentConnection'; connected: boolean; graceMs?: number }
  | { type: 'over'; p: MatchOverPayload }
  | { type: 'resume'; p: MatchResumePayload }
  | { type: 'rematch'; p: RematchStatusPayload }
  | { type: 'toast'; text: string; tone?: 'info' | 'warn' | 'error' }
  | { type: 'clearToast'; id: number };

export const initialState = (name: string): State => ({
  connected: false,
  playerId: null,
  name,
  screen: { kind: 'lobby' },
  toast: null,
});

const newMatch = (found: MatchFoundPayload): MatchView => ({
  found,
  phase: 'countdown',
  countdown: null,
  startedAt: null,
  clockOffset: found.serverNow - Date.now(),
  opponentConnected: true,
});

let toastId = 0;

export const fmtSec = (ms: number) => (Math.max(0, ms) / 1000).toFixed(1);
export const describeResult = (r: DuelResult) => `${r.label} · ${r.score} pts · ${fmtSec(r.timeMs)}s`;

export function reducer(s: State, a: Action): State {
  const withMatch = (f: (m: MatchView) => MatchView | null): State => {
    if (s.screen.kind !== 'match') return s;
    const m = f(s.screen.m);
    return m ? { ...s, screen: { kind: 'match', m } } : s;
  };

  switch (a.type) {
    case 'connected':
      return { ...s, connected: a.value };
    case 'session':
      return { ...s, playerId: a.playerId, name: a.name };
    case 'rename':
      return { ...s, name: a.name };
    case 'lobby':
      return { ...s, screen: { kind: 'lobby' } };
    case 'queue':
      return { ...s, screen: { kind: 'queue', game: a.game, variant: a.variant } };
    case 'room':
      return { ...s, screen: { kind: 'room', code: a.code, game: a.game, variant: a.variant } };
    case 'found':
      return { ...s, toast: null, screen: { kind: 'match', m: newMatch(a.p) } };
    case 'countdown':
      return withMatch((m) => ({ ...m, phase: 'countdown', countdown: a.n }));
    case 'start':
      return withMatch((m) => ({
        ...m,
        phase: 'playing',
        countdown: null,
        startedAt: a.p.startedAt,
        clockOffset: a.p.serverNow - Date.now(),
        start: a.p.data,
      }));
    case 'opponentFinished': {
      const next = withMatch((m) => ({ ...m, opponentFinished: a.p }));
      return { ...next, toast: { id: ++toastId, text: `Opponent finished: ${a.p.label} (${fmtSec(a.p.timeMs)}s)`, tone: 'info' } };
    }
    case 'opponentConnection':
      return withMatch((m) => ({
        ...m,
        opponentConnected: a.connected,
        opponentGraceUntil: a.connected ? undefined : Date.now() + (a.graceMs ?? 15000),
      }));
    case 'over':
      return withMatch((m) => ({ ...m, phase: 'over', countdown: null, over: a.p, opponentFinished: a.p.opponent }));
    case 'rematch':
      return withMatch((m) => ({ ...m, rematch: a.p }));
    case 'resume': {
      const p = a.p;
      const m: MatchView = {
        ...newMatch(p.match),
        phase: p.phase,
        countdown: p.countdown ?? null,
        startedAt: p.startedAt ?? null,
        resume: { data: p.data, you: p.you, at: Date.now() },
        opponentFinished: p.opponentFinished,
        opponentConnected: p.opponentConnected,
        over: p.over,
        rematch: p.rematch,
      };
      return { ...s, screen: { kind: 'match', m } };
    }
    case 'toast':
      return { ...s, toast: { id: ++toastId, text: a.text, tone: a.tone ?? 'info' } };
    case 'clearToast':
      return s.toast?.id === a.id ? { ...s, toast: null } : s;
  }
}

export type { GameId };
