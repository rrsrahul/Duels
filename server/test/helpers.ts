import type { ClientToServerEvents, ServerToClientEvents } from '@duels/shared';
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import { createGameServer, type GameServerOptions } from '../src/gameServer';
import type { Match } from '../src/match';

export type C = Socket<ServerToClientEvents, ClientToServerEvents>;

export interface Harness {
  gs: ReturnType<typeof createGameServer>;
  client(auth?: Record<string, string>): C;
  onlyMatch(): Match;
  close(): Promise<void>;
}

export async function harness(opts: GameServerOptions = {}): Promise<Harness> {
  const http: HttpServer = createServer();
  const gs = createGameServer(http, {
    ...opts,
    timings: { countdownSeconds: 0, disconnectGraceMs: 300, maxMatchMs: 60_000, ...opts.timings },
  });
  await new Promise<void>((r) => http.listen(0, r));
  const url = `http://localhost:${(http.address() as AddressInfo).port}`;
  const clients: C[] = [];
  return {
    gs,
    client(auth = {}) {
      const c: C = connect(url, { auth, transports: ['websocket'], forceNew: true, reconnection: false });
      clients.push(c);
      return c;
    },
    onlyMatch() {
      let m: Match | undefined;
      for (const x of (gs.matches as any).m.values()) m = x;
      return m!;
    },
    async close() {
      clients.splice(0).forEach((c) => c.disconnect());
      gs.io.close();
      await new Promise((r) => setTimeout(r, 20));
    },
  };
}

export const once = <E extends keyof ServerToClientEvents>(c: C, e: E) =>
  new Promise<Parameters<ServerToClientEvents[E]>[0]>((res) => (c as any).once(e, res));

/** Two named clients queue for the same game and get matched; resolves at game:start. */
export async function quickMatch(h: Harness, game: string, variant: string) {
  const a = h.client({ name: 'Alice' });
  const b = h.client({ name: 'Bob' });
  await Promise.all([once(a, 'session'), once(b, 'session')]);
  const fa = once(a, 'match:found');
  const sa = once(a, 'game:start');
  const sb = once(b, 'game:start');
  a.emit('queue:join', { game, variant } as any);
  await once(a, 'queue:waiting');
  b.emit('queue:join', { game, variant } as any);
  const [found, startA, startB] = await Promise.all([fa, sa, sb]);
  return { a, b, found, startA, startB, match: h.onlyMatch() };
}
