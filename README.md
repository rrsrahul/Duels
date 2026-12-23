# ⚔️ Duels

1v1 browser games. Both players get **the same seed** (the same board, pieces,
food, track or puzzle), start on a server-synced 3‑2‑1 countdown, and race. In
the action and arcade games you **watch your opponent's screen live** next to
your own.

| Group | Game | Mode | How you win |
|---|---|---|---|
| Action | 🐍 Snake | live race | Most food in 2:00; crashing ends your run |
| Action | 🧱 Stackfall | live race | Most points in 2:00 (lines 100/300/500/800 × level); topping out ends your run |
| Puzzle | 💣 Minesweeper | hidden race | First to clear; a mine ends your run. Beginner 8×8, Intermediate, Expert |
| Puzzle | 🔢 Merge | live race | Make 2048 first, or the higher score after 3:00 |
| Puzzle | 🃏 Pairs | hidden race | First to match every pair (4×4 or 6×6) |
| Puzzle | 🧩 Slide | live race | First to put the tiles in order (3×3 or 4×4) |
| Puzzle | 9️⃣ Sudoku | hidden race | First correct grid. A full but wrong grid costs +30 s |
| Arcade | 🏓 Bricks | live race | Most points in 2:00; 3 balls |
| Arcade | 🪁 Glide | live race | Most gaps passed (max 2:00) |
| Arcade | 🏃 Runner | live race | Longest distance (max 2:00) |
| Turn-based | 🔴 Four in a Row | turn duel | Connect four; 20 s per move |
| Turn-based | ❌ Tic-tac-toe | turn duel | First to two rounds; 15 s per move |

Ties in score races go to whoever survived longer.

Every game is an original take on its genre, with its own name and look.

- **Quick Match** has one queue per game and variant. **Private rooms** use a
  5-character code or an invite link (`/?room=CODE`).
- **Rematch** once both players accept (seats swap, so the other player
  starts). **Disconnect grace** is 15 s: reconnect within it and you resume;
  stay away longer and you forfeit.
- **The server decides results.** See *How the three modes work* below.

See [docs/PLAN.md](docs/PLAN.md) for the layout, the socket event contract,
and how to add a game.

## Repo layout

```
shared/   @duels/shared  Game rules and engines (pure, deterministic), socket event types, catalog (Vitest)
server/   @duels/server  Node + Socket.IO: matchmaking, rooms, match lifecycle, per-game sessions
client/   @duels/client  React + Vite + TypeScript + Tailwind v4; one View per game
```

## Running locally

Requirements: Node 20+ and pnpm 9 (via Corepack, which ships with Node).

```powershell
corepack enable          # once; puts pnpm on your PATH (may need an admin shell on Windows)
pnpm install
pnpm dev                 # server on :3001, Vite on :5173 (proxies /socket.io)
```

Open http://localhost:5173 in **two browser windows**, pick the same game, and
hit Quick Match in both. Each tab is its own player (identity lives in
`sessionStorage`). Use two *windows* rather than two tabs for the live games:
browsers pause animation in background tabs, and the server then runs that
player on without input.

From a phone on the same Wi-Fi, open `http://<your-LAN-IP>:5173`.

If `corepack enable` fails for lack of permissions, prefix commands with
`corepack`, e.g. `corepack pnpm install`.

### Tests and checks

```powershell
pnpm test        # shared engine/rules tests + server integration tests (real Socket.IO clients)
pnpm typecheck
```

### Production build locally

```powershell
pnpm build       # client -> client/dist, server -> server/dist/index.js (shared is bundled in)
pnpm start       # serves the client, /health and Socket.IO on $PORT (default 3001)
```

## Configuration

| Env var               | Default        | Meaning |
|-----------------------|----------------|---------|
| `PORT`                | `3001`         | HTTP + WebSocket port (Railway/Render set this) |
| `CORS_ORIGIN`         | *(same origin)*| Comma-separated origins, only needed if the client is hosted elsewhere |
| `DISCONNECT_GRACE_MS` | `15000`        | How long a dropped player may reconnect before forfeiting |
| `COUNTDOWN_SECONDS`   | `3`            | Pre-game countdown |
| `MAX_MATCH_MS`        | `1800000`      | Hard cap per match; compares scores when hit |
| `CLIENT_DIST`         | `client/dist`  | Where the built client lives |
| `VITE_SERVER_URL`     | *(same origin)*| Client build-time: Socket.IO URL if the API is on another host |

## Deploying

The server serves the built client itself, so **one web service** is enough.
State is in memory, so run **a single instance** (see *Scaling*).

### Render (free plan)

Use the included [`render.yaml`](render.yaml) blueprint (**New → Blueprint**,
pick the repo), or by hand:

1. **New → Web Service**, connect the repo, runtime **Node**, plan **Free**.
2. **Build command:** `corepack enable && pnpm install --frozen-lockfile && pnpm build`
3. **Start command:** `pnpm start`
4. **Health check path:** `/health`
5. WebSockets work out of the box. The free plan sleeps after ~15 minutes
   idle, so the first visit after a sleep takes a little while to wake up.

**Custom domain:** in the service's **Settings → Custom Domains**, add e.g.
`games.example.com`. Then at your DNS provider, add the `CNAME` record Render
shows (`games` → `<service>.onrender.com`). Render issues the TLS certificate
itself. A subdomain is much simpler than a sub-path like `/games/duels`, which
would need a base-path build and a proxy that forwards WebSockets.

### Railway

1. **New Project → Deploy from GitHub repo**.
2. **Build command:** `pnpm install --frozen-lockfile && pnpm build`.
   **Start command:** `pnpm start`.
3. **Settings → Networking → Generate Domain** (Railway injects `PORT`).
   Health check `/health`. Keep replicas at **1**.

## How the three modes work

- **Hidden race** (Minesweeper, Pairs, Sudoku). Secret state (mines, card
  layout, the Sudoku solution) lives only on the server. Clients send actions,
  and the server replies with just what each action reveals to that player.
  The opponent learns only your final result. Everything is revealed once the
  match ends.
- **Live race** (Snake, Stackfall, Merge, Slide, Bricks, Glide, Runner). Each
  game is a deterministic fixed-tick engine in `shared/` (seeded RNG; only
  `+ - * /` arithmetic, which is identical in every JS engine).
  - **Your client** runs it locally, so controls have no lag, and sends input
    batches `{upTo, inputs:[{t, i}]}` every 100 ms.
  - **The server** replays the same engine on those inputs; its copy is the
    score of record.
    - It caps ticks at server time + 1 s, so a client can't fast-forward.
    - If a client lags more than 3 s, the server moves that player on without
      input.
    - If an input arrives too late to apply, the server sends the client a
      resync.
  - About 10 times a second the server streams each player's view to the
    opponent's mini screen.
- **Turn duel** (Four in a Row, Tic-tac-toe). The server keeps one board,
  checks whose turn it is and whether each move is legal, runs the move clock,
  and broadcasts every change.

Every payload is shape-checked. Each socket has a token bucket: `game:input`
gets a burst of 30 at 20/s, and everything else a burst of 10 at 2/s.
Socket.IO payloads are capped at 16 KB.

### Scaling past one instance (Redis)

`server/src/store/types.ts` defines small `QueueStore`, `RoomStore` and
`KeyValueStore` interfaces, with in-memory implementations in
`store/memory.ts`. To scale out:

1. Implement the queue and room stores with Redis (a list per `game:variant`
   queue, and hashes with a TTL for rooms).
2. Add `@socket.io/redis-adapter`. All emits already go to per-player rooms
   (`p:<playerId>`).
3. Keep each `Match` on the node that created it (it owns timers and game
   state), using sticky sessions or a `matchId → node` map.
