# Duels: architecture and contracts

## Layout

```
duels/
├─ shared/src/
│  ├─ rng.ts                     seeded RNG (mulberry32)
│  ├─ platform/
│  │  ├─ types.ts                GameId, GameMode, DuelResult, OverReason, Decision…
│  │  ├─ decide.ts               decideGoalRace / decideScoreRace (+ clinch rules)
│  │  ├─ live.ts                 LiveEngine interface, input batches, replay()
│  │  └─ events.ts               typed Socket.IO contract
│  └─ games/
│     ├─ meta.ts                 catalog: names, icons, rules, controls, variants
│     ├─ minesweeper/            board generation, reveal/chord, protocol
│     ├─ snake/ stackfall/ merge/ slide/ bricks/ glide/ runner/   live engines
│     ├─ pairs/ sudoku/          layouts / generator + solver, protocol types
│     └─ turn/                   TurnRules for Four in a Row and Tic-tac-toe
├─ server/src/
│  ├─ index.ts config.ts static.ts rateLimit.ts players.ts store/
│  ├─ gameServer.ts             queues per game:variant, rooms, socket handlers
│  ├─ match.ts                  generic lifecycle: countdown, start, timeout, finish,
│  │                            disconnect grace, resume, rematch
│  └─ games/
│     ├─ types.ts               GameSession / SessionCtx
│     ├─ index.ts               SESSIONS registry
│     ├─ minesweeper.ts pairs.ts sudoku.ts   hidden-race sessions
│     ├─ liveRace.ts            liveSession(engine): replay + spectating for any LiveEngine
│     └─ turnDuel.ts            turnSession(rules): one board, move clock, rounds
└─ client/src/
   ├─ App.tsx store.ts socket.ts
   ├─ components/               Lobby (game picker), Waiting, MatchScreen (HUD, countdown,
   │                            result, rematch), MatchClock
   ├─ platform/
   │  ├─ hooks.ts               useSocketEvent, useNow, sendInput
   │  └─ LiveGame.tsx           local sim loop, input batching, resync, your canvas
   │                            + opponent canvas, keys/swipe/tap/drag/press
   └─ games/<id>/View.tsx       one per game (canvas renderer + controls for live games)
```

## Event contract (shared/src/platform/events.ts)

Client → server: `player:name`, `queue:join {game, variant}`, `queue:leave`,
`room:create {game, variant}` (ack), `room:join {code}` (ack), `room:leave`,
`game:input <game-specific>`, `rematch:request`, `match:leave`.

Server → client: `session`, `queue:waiting`, `room:waiting`,
`match:found {matchId, game, variant, seat, opponent, info}`,
`match:countdown`, `game:start {startedAt, serverNow, data}`,
`game:update <game-specific>`, `opponent:view` (live games),
`opponent:finished DuelResult`, `opponent:connection`,
`match:over {winner, reason, you, opponent, reveal?}`, `match:resume`,
`rematch:status`, `error:msg`.

## Win rules

- **Goal race** (`decideGoalRace`: Minesweeper, Pairs, Sudoku, Slide).
  - The first to complete wins; if both complete, the faster time wins.
  - If both runs fail, the higher score wins, then the faster time.
  - A failed player loses as soon as the other completes, or once the other
    passes their score (a clinch).
- **Score race** (`decideScoreRace`: Snake, Stackfall, Merge, Bricks, Glide, Runner).
  - Completing (e.g. making 2048) wins outright.
  - Once both runs are over, the higher score wins, then the longer survival.
  - A survivor clinches as soon as their score beats a finished opponent's.
- **Turn duel**: a line wins the round. A full board is a drawn round.
  Running out of time loses the round. The match goes to `roundsToWin`.
- **Hard cap**: after `MAX_MATCH_MS` the match is compared by score.

## Adding a game

1. Add the id to `GameId` and an entry to `GAMES` in `shared/src/games/meta.ts`.
2. Write the rules or engine in `shared/src/games/<id>/` with Vitest tests.
   For a live game, implement `LiveEngine` and keep it deterministic.
3. Register a session in `server/src/games/index.ts`:
   `liveSession(engine)`, `turnSession(rules)`, or a custom hidden-race session.
4. Add `client/src/games/<id>/View.tsx` and register it in
   `client/src/games/registry.ts`. Live games only need a `LiveGameConfig`:
   a renderer plus key and touch mappings.
5. Set `available: true`.
