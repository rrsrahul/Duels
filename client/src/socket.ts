import type { ClientToServerEvents, ServerToClientEvents } from '@duels/shared';
import { io, type Socket } from 'socket.io-client';

const TOKEN_KEY = 'duels.token'; // per tab, so two tabs = two players; survives reloads
const NAME_KEY = 'duels.name';

export const getName = () => localStorage.getItem(NAME_KEY) ?? '';
export const setName = (n: string) => localStorage.setItem(NAME_KEY, n);
export const setToken = (t: string) => sessionStorage.setItem(TOKEN_KEY, t);

/** Same origin by default (dev uses Vite's proxy). Set VITE_SERVER_URL if the API is hosted elsewhere. */
const URL = import.meta.env.VITE_SERVER_URL || undefined;

export type DuelSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export const socket: DuelSocket = io(URL as string, {
  autoConnect: false,
  transports: ['websocket', 'polling'],
  auth: (cb) => cb({ token: sessionStorage.getItem(TOKEN_KEY) ?? '', name: getName() }),
});
