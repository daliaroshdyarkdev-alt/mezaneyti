import { useEffect, useState, type ReactNode } from 'react';
import type { Lang, Tx } from '../types';
import { missingFields } from '../lib/finance';
import { ask, money, shortDate, show, type T } from '../lib/i18n';
import { pocketLabel } from '../lib/pockets';
import type { Weekly } from '../lib/reminders';

/** The current time, refreshed every minute and when the app comes back to the front. */
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, []);
  return now;
}

const Shell = ({ id, title, sub, children }: { id: string; title: string; sub?: string; children: ReactNode }) => (
  <div data-reminder={id} role="region" aria-label={title} className="rounded-2xl border-2 border-emerald-700 bg-emerald-50 p-4 dark:border-emerald-500 dark:bg-emerald-950">
    <div className="flex flex-wrap items-baseline justify-between gap-x-2">
      <h2 className="font-semibold">{title}</h2>
      {sub && <span className="mut text-xs"><bdi>{sub}</bdi></span>}
    </div>
    {children}
  </div>
);

const second = 'min-h-11 rounded-xl px-3 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100 dark:text-emerald-200 dark:hover:bg-emerald-900';

export function WeeklyCard({ w, t, lang, needs, onReview, onReport, onDone }: {
  w: Weekly; t: T; lang: Lang; needs: number; onReview: () => void; onReport: () => void; onDone: () => void;
}) {
  const day = (d: Date) => shortDate(d.toISOString(), lang);
  return (
    <Shell id="week" title={t.weekTitle} sub={`${day(w.from)} – ${day(w.to)}`}>
      <p className="mt-1 text-xl font-bold tabular-nums">{t.weekSpent(money(w.spending, t))}</p>
      <ul className="mt-1 grid gap-0.5 text-sm">
        {w.change != null && <li>{t.weekChange(w.change)}</li>}
        {w.income > 0 && <li>{t.income}: <bdi>{money(w.income, t)}</bdi></li>}
        {w.top && <li>{t.weekTop(t.cats[w.top[0]], show(w.top[1], t))}</li>}
        {w.limit && <li>{t.weekLimit(pocketLabel(w.limit.pocket, t), show(w.limit.spent, t), show(w.limit.pocket.limit, t))}</li>}
        {needs > 0 && <li className="font-semibold">{t.reviewCount(needs)}</li>}
      </ul>
      <div className="mt-3 flex flex-wrap gap-1">
        {needs > 0 && <button className="btn-primary text-sm" onClick={onReview}>{t.reviewNow}</button>}
        <button className={needs > 0 ? second : 'btn-primary text-sm'} onClick={onReport}>{t.openReport}</button>
        <button className={second} onClick={onDone}>{t.gotIt}</button>
      </div>
    </Shell>
  );
}

export function ReviewCard({ list, t, onReview, onDone }: { list: Tx[]; t: T; onReview: () => void; onDone: () => void }) {
  return (
    <Shell id="review" title={t.reviewCount(list.length)}>
      <ul className="mt-1.5 grid gap-0.5 text-sm">
        {list.slice(0, 3).map(x => (
          <li key={x.id} className="truncate">
            {/* What the user typed can contain the amount, so it is replaced while amounts are hidden. */}
            <bdi>{t.hide ? (x.category ? t.cats[x.category] : t.types[x.type]) : x.text}</bdi>: {ask(missingFields(x), t, !!x.toPocket)}
          </li>
        ))}
        {list.length > 3 && <li className="mut">{t.andMore(list.length - 3)}</li>}
      </ul>
      <div className="mt-3 flex flex-wrap gap-1">
        <button className="btn-primary text-sm" onClick={onReview}>{t.reviewNow}</button>
        <button className={second} onClick={onDone}>{t.tomorrow}</button>
      </div>
    </Shell>
  );
}
