import { money, show, type T } from '../lib/i18n';

export interface PocketCard {
  id: string;
  label: string;
  balance: number;
  spent: number; // this month
  limit?: number; // monthly spending limit
}

interface Props {
  t: T; pockets: PocketCard[]; sel: string;
  onSel: (id: string) => void; onManage: () => void; onMove: () => void;
}

/** One card per pocket; tapping one shows only that pocket. The bar appears only with a monthly limit: how much of it is spent. */
export function PocketCards({ t, pockets, sel, onSel, onManage, onMove }: Props) {
  // Up to four wrap in a grid. On phones, more become two rows that scroll sideways, so transactions stay close.
  const grid = pockets.length > 4
    ? 'max-md:-mx-4 max-md:auto-cols-[44%] max-md:grid-flow-col max-md:grid-rows-2 max-md:snap-x max-md:scroll-px-4 max-md:overflow-x-auto max-md:px-4 max-md:pb-1 md:grid-cols-2'
    : 'grid-cols-2';
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">{t.pocketsTitle}</h2>
        <button onClick={onManage} className="link -me-2 px-2 py-2.5 text-sm">+ {t.addPocket}</button>
      </div>
      {pockets.some(p => p.limit)
        ? <p className="mut mb-2 text-xs">{t.barMeaning}</p>
        : <button onClick={onManage} className="link -mt-2 block py-2 text-start text-xs">{t.setLimit}</button>}
      <div className={`grid gap-3 ${grid}`} role="group" aria-label={t.pocketsTitle}>
        {pockets.map(p => {
          const used = p.limit ? p.spent / p.limit : 0;
          const on = sel === p.id;
          return (
            <button key={p.id} data-pocket={p.id} aria-pressed={on} onClick={() => onSel(on ? 'all' : p.id)}
              className={`flex min-w-0 snap-start flex-col rounded-2xl border-2 bg-white p-3 text-start shadow-sm transition dark:bg-slate-900 ${on ? 'border-emerald-700 dark:border-emerald-400' : 'border-slate-200 hover:border-emerald-500 dark:border-slate-700'}`}>
              <span className="block truncate text-sm font-medium" dir="auto">{p.label}</span>
              <span className="block truncate text-lg font-bold tabular-nums"><bdi>{money(p.balance, t)}</bdi></span>
              {p.limit ? (
                <>
                  <span className="my-1.5 block h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700" aria-hidden>
                    <span className={`block h-full rounded-full ${used > 1 ? 'bg-rose-600 dark:bg-rose-400' : used >= 0.8 ? 'bg-amber-500' : 'bg-emerald-600 dark:bg-emerald-400'}`} style={{ width: `${Math.min(used, 1) * 100}%` }} />
                  </span>
                  <span className="mut block text-xs">{t.spentOf(show(p.spent, t), show(p.limit, t))}</span>
                  {used > 1 && <span className="block text-xs font-medium text-rose-700 dark:text-rose-300">{t.overLimit(show(Math.round((p.spent - p.limit) * 100) / 100, t))}</span>}
                </>
              ) : <span className="mut mt-0.5 block text-xs">{t.spentMonth(show(p.spent, t))}</span>}
            </button>
          );
        })}
      </div>
      {pockets.length > 1 && <button onClick={onMove} className="link -mx-1 mt-1 px-1 py-2.5 text-start text-sm">⇄ {t.moveMoney}</button>}
    </div>
  );
}
