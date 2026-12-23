import { useEffect } from 'react';
import type { State } from '../store';

export function Toast({ toast, onDone }: { toast: State['toast']; onDone(id: number): void }) {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => onDone(toast.id), 4000);
    return () => clearTimeout(t);
  }, [toast, onDone]);
  if (!toast) return null;
  const tone =
    toast.tone === 'error' ? 'border-rose-500/50 bg-rose-950 text-rose-100' : toast.tone === 'warn' ? 'border-amber-500/50 bg-amber-950 text-amber-100' : 'border-sky-500/50 bg-slate-900 text-slate-100';
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-3">
      <div key={toast.id} role="status" className={`animate-slide-in pointer-events-auto rounded-xl border px-4 py-2.5 text-sm shadow-xl ${tone}`}>
        {toast.text}
      </div>
    </div>
  );
}
