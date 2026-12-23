import type { ServerToClientEvents } from '@duels/shared';
import { useEffect, useRef, useState } from 'react';
import { socket } from '../socket';

/** Subscribe to a server event for the lifetime of the component, with a fresh handler each render. */
export function useSocketEvent<E extends keyof ServerToClientEvents>(event: E, handler: ServerToClientEvents[E]) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const fn = ((...args: unknown[]) => (ref.current as (...a: unknown[]) => void)(...args)) as ServerToClientEvents[E];
    socket.on(event, fn as never);
    return () => {
      socket.off(event, fn as never);
    };
  }, [event]);
}

/** Re-render on an interval while `active`. Returns Date.now(). */
export function useNow(active: boolean, interval = 100) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(id);
  }, [active, interval]);
  return now;
}

export const sendInput = (data: unknown) => socket.emit('game:input', data);
