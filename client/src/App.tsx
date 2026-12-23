import type { QueueKey } from '@duels/shared';
import { useCallback, useEffect, useReducer, useRef } from 'react';
import { Lobby } from './components/Lobby';
import { MatchScreen } from './components/MatchScreen';
import { Toast } from './components/Toast';
import { Waiting } from './components/Waiting';
import { getName, setName, setToken, socket } from './socket';
import { initialState, reducer, type State } from './store';

export default function App() {
  const [state, dispatch] = useReducer(reducer, getName(), initialState);
  const stateRef = useRef<State>(state);
  stateRef.current = state;

  useEffect(() => {
    let pendingRoom = new URLSearchParams(location.search).get('room');

    socket.on('connect', () => dispatch({ type: 'connected', value: true }));
    socket.on('disconnect', () => dispatch({ type: 'connected', value: false }));
    socket.on('session', ({ playerId, name, token }) => {
      const prev = stateRef.current;
      setToken(token);
      dispatch({ type: 'session', playerId, name });
      if (prev.playerId && prev.playerId !== playerId) {
        // Server didn't recognise us (restart or expired); start over.
        if (prev.screen.kind !== 'lobby') dispatch({ type: 'toast', text: 'Connection lost. Your session was reset.', tone: 'warn' });
        dispatch({ type: 'lobby' });
      } else if (prev.playerId) {
        // Reconnected as the same player; queues and rooms were dropped on disconnect.
        if (prev.screen.kind === 'queue') socket.emit('queue:join', { game: prev.screen.game, variant: prev.screen.variant });
        if (prev.screen.kind === 'room') {
          dispatch({ type: 'toast', text: 'Room closed while you were offline.', tone: 'warn' });
          dispatch({ type: 'lobby' });
        }
      }
      if (pendingRoom) {
        const code = pendingRoom.toUpperCase();
        pendingRoom = null;
        history.replaceState(null, '', location.pathname);
        socket.emit('room:join', { code }, (res) => {
          if (!res.ok) dispatch({ type: 'toast', text: res.error, tone: 'error' });
        });
      }
    });
    socket.on('queue:waiting', (k) => dispatch({ type: 'queue', ...k }));
    socket.on('room:waiting', (k) => dispatch({ type: 'room', ...k }));
    socket.on('match:found', (p) => dispatch({ type: 'found', p }));
    socket.on('match:countdown', ({ n }) => dispatch({ type: 'countdown', n }));
    socket.on('game:start', (p) => dispatch({ type: 'start', p }));
    socket.on('opponent:finished', (p) => dispatch({ type: 'opponentFinished', p }));
    socket.on('opponent:connection', (p) => dispatch({ type: 'opponentConnection', ...p }));
    socket.on('match:over', (p) => dispatch({ type: 'over', p }));
    socket.on('match:resume', (p) => dispatch({ type: 'resume', p }));
    socket.on('rematch:status', (p) => dispatch({ type: 'rematch', p }));
    socket.on('error:msg', ({ code, message }) => dispatch({ type: 'toast', text: message, tone: code === 'rate_limited' ? 'warn' : 'error' }));

    socket.connect();
    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, []);

  const quick = useCallback((k: QueueKey) => socket.emit('queue:join', k), []);
  const createRoom = useCallback((k: QueueKey) => {
    socket.emit('room:create', k, (res) => {
      if (!res.ok) dispatch({ type: 'toast', text: res.error, tone: 'error' });
    });
  }, []);
  const joinRoom = useCallback((code: string) => {
    socket.emit('room:join', { code }, (res) => {
      if (!res.ok) dispatch({ type: 'toast', text: res.error, tone: 'error' });
    });
  }, []);
  const changeName = useCallback((name: string) => {
    setName(name);
    socket.emit('player:name', { name });
    dispatch({ type: 'rename', name });
  }, []);
  const cancelWaiting = useCallback(() => {
    const s = stateRef.current.screen;
    socket.emit(s.kind === 'room' ? 'room:leave' : 'queue:leave');
    dispatch({ type: 'lobby' });
  }, []);
  const rematch = useCallback(() => socket.emit('rematch:request'), []);
  const leave = useCallback(() => {
    socket.emit('match:leave');
    dispatch({ type: 'lobby' });
  }, []);
  const clearToast = useCallback((id: number) => dispatch({ type: 'clearToast', id }), []);

  const { screen } = state;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-4 py-3">
        <button
          onClick={() => {
            if (screen.kind === 'queue' || screen.kind === 'room') cancelWaiting();
          }}
          className="flex items-center gap-2"
        >
          <span className="text-2xl">⚔️</span>
          <span className="text-xl font-black tracking-tight">Duels</span>
        </button>
        <span className={`flex items-center gap-1.5 text-xs ${state.connected ? 'text-slate-500' : 'text-amber-300'}`}>
          <span className={`h-2 w-2 rounded-full ${state.connected ? 'bg-emerald-400' : 'animate-pulse bg-amber-400'}`} />
          {state.connected ? state.name : 'Reconnecting…'}
        </span>
      </header>

      <main className="flex flex-1 flex-col items-center px-3 pb-8 pt-4">
        {screen.kind === 'lobby' && (
          <Lobby name={state.name} connected={state.connected} onName={changeName} onQuick={quick} onCreateRoom={createRoom} onJoinRoom={joinRoom} />
        )}
        {screen.kind === 'queue' && <Waiting kind="queue" k={screen} onCancel={cancelWaiting} />}
        {screen.kind === 'room' && <Waiting kind="room" k={screen} code={screen.code} onCancel={cancelWaiting} />}
        {screen.kind === 'match' && <MatchScreen m={screen.m} onRematch={rematch} onLeave={leave} />}
      </main>

      <Toast toast={state.toast} onDone={clearToast} />
    </div>
  );
}
