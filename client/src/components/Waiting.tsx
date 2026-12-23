import { GAMES, type QueueKey } from '@duels/shared';
import { useState } from 'react';

export function Waiting(props: { kind: 'queue' | 'room'; k: QueueKey; code?: string; onCancel(): void }) {
  const [copied, setCopied] = useState(false);
  const meta = GAMES[props.k.game];
  const variant = meta.variants.find((v) => v.id === props.k.variant);
  const label = `${meta.name}${variant && variant.id !== 'standard' ? ` · ${variant.label}` : ''}`;
  const link = props.code ? `${location.origin}/?room=${props.code}` : '';

  const share = async () => {
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: 'Duels', text: `Play ${meta.name} against me on Duels. Code ${props.code}`, url: link });
        return;
      }
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* user cancelled */
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-6 text-center">
      <div className="relative h-16 w-16">
        <div className="absolute inset-0 animate-ping rounded-full bg-sky-500/30" />
        <div className="absolute inset-2 flex items-center justify-center rounded-full bg-sky-500/20 text-2xl">{meta.icon}</div>
      </div>
      {props.kind === 'queue' ? (
        <>
          <h2 className="text-xl font-semibold">Finding an opponent…</h2>
          <p className="text-slate-400">{label}</p>
        </>
      ) : (
        <>
          <h2 className="text-xl font-semibold">Waiting for your friend</h2>
          <p className="text-slate-400">Share this code. They enter it on the home screen.</p>
          <div className="select-all rounded-xl border border-slate-700 bg-slate-900 px-6 py-4 font-mono text-4xl font-bold tracking-[0.35em]">{props.code}</div>
          <button onClick={share} className="rounded-lg bg-sky-500 px-4 py-2 font-semibold text-slate-950 hover:bg-sky-400">
            {copied ? 'Link copied ✓' : 'Share invite link'}
          </button>
          <p className="text-sm text-slate-500">{label}</p>
        </>
      )}
      <button onClick={props.onCancel} className="text-sm text-slate-400 underline-offset-4 hover:text-slate-200 hover:underline">
        Cancel
      </button>
    </div>
  );
}
