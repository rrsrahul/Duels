import { GAMES, GAME_IDS, GROUP_LABELS, type GameGroup, type GameId, type QueueKey } from '@duels/shared';
import { useState } from 'react';

interface Props {
  name: string;
  connected: boolean;
  onName(name: string): void;
  onQuick(k: QueueKey): void;
  onCreateRoom(k: QueueKey): void;
  onJoinRoom(code: string): void;
}

const GROUP_ORDER: GameGroup[] = ['action', 'puzzle', 'arcade', 'turn'];

function loadPick(): QueueKey {
  try {
    const p = JSON.parse(localStorage.getItem('duels.pick') ?? '');
    if (GAMES[p.game as GameId]?.available && GAMES[p.game as GameId].variants.some((v) => v.id === p.variant)) return p;
  } catch {
    /* ignore */
  }
  return { game: 'minesweeper', variant: 'beginner' };
}

export function Lobby({ name, connected, onName, onQuick, onCreateRoom, onJoinRoom }: Props) {
  const [pick, setPick] = useState<QueueKey>(loadPick);
  const [draftName, setDraftName] = useState(name);
  const [code, setCode] = useState('');
  const meta = GAMES[pick.game];

  const choose = (k: QueueKey) => {
    setPick(k);
    localStorage.setItem('duels.pick', JSON.stringify(k));
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 lg:flex-row lg:items-start">
      {/* Game picker */}
      <div className="flex flex-1 flex-col gap-5">
        {GROUP_ORDER.map((g) => (
          <section key={g}>
            <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-slate-400">{GROUP_LABELS[g]}</h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {GAME_IDS.filter((id) => GAMES[id].group === g).map((id) => {
                const gm = GAMES[id];
                const active = id === pick.game;
                return (
                  <button
                    key={id}
                    disabled={!gm.available}
                    onClick={() => choose({ game: id, variant: gm.variants[0].id })}
                    className={`relative rounded-xl border p-3 text-left transition ${
                      active ? 'border-sky-500 bg-sky-500/15' : 'border-slate-800 bg-slate-900 hover:border-slate-600'
                    } disabled:cursor-not-allowed disabled:opacity-40`}
                  >
                    <div className="text-2xl">{gm.icon}</div>
                    <div className="mt-1 text-sm font-semibold">{gm.name}</div>
                    <div className="text-xs leading-snug text-slate-400">{gm.tagline}</div>
                    {!gm.available && <span className="absolute right-2 top-2 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">Soon</span>}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {/* Play panel */}
      <div className="flex w-full flex-col gap-5 lg:sticky lg:top-4 lg:w-80">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">Your name</span>
          <input
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 outline-none focus:border-sky-500"
            value={draftName}
            maxLength={16}
            placeholder="Anonymous"
            onChange={(e) => setDraftName(e.target.value)}
            onBlur={() => draftName.trim() && draftName !== name && onName(draftName.trim())}
          />
        </label>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="flex items-center gap-2">
            <span className="text-2xl">{meta.icon}</span>
            <span className="text-lg font-bold">{meta.name}</span>
          </div>
          <p className="mt-1 text-sm text-slate-300">{meta.rule}</p>
          <p className="mt-1 text-xs text-slate-500">{meta.controls}</p>
          {meta.variants.length > 1 && (
            <div className="mt-3 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${meta.variants.length}, minmax(0, 1fr))` }}>
              {meta.variants.map((v) => (
                <button
                  key={v.id}
                  onClick={() => choose({ game: pick.game, variant: v.id })}
                  className={`rounded-lg border px-1.5 py-2 text-center transition ${
                    v.id === pick.variant ? 'border-sky-500 bg-sky-500/15 text-sky-100' : 'border-slate-700 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <div className="text-xs font-semibold">{v.label}</div>
                  {v.detail && <div className="mt-0.5 text-[10px] text-slate-400">{v.detail}</div>}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          disabled={!connected}
          onClick={() => onQuick(pick)}
          className="rounded-xl bg-sky-500 px-4 py-4 text-lg font-bold text-slate-950 shadow-lg shadow-sky-500/20 transition hover:bg-sky-400 disabled:opacity-50"
        >
          ⚡ Quick Match
        </button>

        <div className="flex items-center gap-3 text-xs uppercase tracking-wider text-slate-500">
          <div className="h-px flex-1 bg-slate-800" /> or play a friend <div className="h-px flex-1 bg-slate-800" />
        </div>

        <button
          disabled={!connected}
          onClick={() => onCreateRoom(pick)}
          className="rounded-xl border border-slate-600 px-4 py-3 font-semibold transition hover:bg-slate-800 disabled:opacity-50"
        >
          Create private room
        </button>

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.trim().length === 5) onJoinRoom(code.trim().toUpperCase());
          }}
        >
          <input
            className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 font-mono uppercase tracking-[0.3em] outline-none focus:border-sky-500"
            value={code}
            maxLength={5}
            placeholder="CODE"
            autoCapitalize="characters"
            autoComplete="off"
            onChange={(e) => setCode(e.target.value.replace(/[^a-z0-9]/gi, '').toUpperCase())}
          />
          <button disabled={!connected || code.length !== 5} className="rounded-lg bg-slate-700 px-5 font-semibold transition hover:bg-slate-600 disabled:opacity-50">
            Join
          </button>
        </form>
      </div>
    </div>
  );
}
