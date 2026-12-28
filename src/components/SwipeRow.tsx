import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import type { T } from '../lib/i18n';

const W = 152; // width of the two actions
const SEEN = 'mezaneyti:swiped';
export const swipeSeen = () => localStorage.getItem(SEEN) === '1';

interface Props { t: T; open: boolean; onOpen: (open: boolean) => void; onEdit: () => void; onDelete: () => void; children: ReactNode }

/** Slide a row towards its start edge to show Edit and Delete. Tapping the row still opens it, so nothing depends on swiping. */
export function SwipeRow({ t, open, onOpen, onEdit, onDelete, children }: Props) {
  const [drag, setDrag] = useState<number | null>(null);
  const from = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef(false);
  const sign = document.documentElement.dir === 'rtl' ? 1 : -1;
  const base = open ? W : 0;
  const pos = drag ?? base;

  const move = (e: PointerEvent) => {
    if (!from.current) return;
    const dx = e.clientX - from.current.x, dy = e.clientY - from.current.y;
    if (!moved.current) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) >= Math.abs(dx)) { from.current = null; return; } // scrolling the page
      moved.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    setDrag(Math.min(W, Math.max(0, base + dx * sign)));
  };
  const end = () => {
    if (from.current && drag != null) {
      const show = open ? drag > W * 0.7 : drag > W * 0.3;
      if (show) localStorage.setItem(SEEN, '1');
      onOpen(show);
    }
    from.current = null;
    setDrag(null);
    setTimeout(() => { moved.current = false; }, 50); // only the click right after a swipe is ignored
  };

  return (
    <div className="relative overflow-hidden">
      <div className={`absolute inset-y-1 end-0 flex gap-1 ${pos ? '' : 'invisible'}`} style={{ width: W }}>
        <button onClick={() => { onOpen(false); onEdit(); }} className="ms-1 flex-1 rounded-xl bg-slate-200 text-sm font-medium text-slate-800 dark:bg-slate-700 dark:text-slate-100">{t.edit}</button>
        <button onClick={() => { onOpen(false); onDelete(); }} className="flex-1 rounded-xl bg-rose-700 text-sm font-medium text-white">{t.del}</button>
      </div>
      <div className={`relative touch-pan-y select-none bg-white dark:bg-slate-900 ${drag == null ? 'transition-transform' : ''}`}
        style={{ transform: pos ? `translateX(${pos * sign}px)` : undefined }}
        onPointerDown={e => { moved.current = false; from.current = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY } : null; }}
        onPointerMove={move} onPointerUp={end} onPointerCancel={end}
        onClickCapture={e => {
          // The end of a swipe is not a tap, and tapping an open row only closes it.
          if (!moved.current && !open) return;
          e.stopPropagation();
          if (!moved.current) onOpen(false);
          moved.current = false;
        }}>
        {children}
      </div>
    </div>
  );
}
