import { useState } from 'react';
import type { Settings, Tx } from '../types';
import { balance, debts, monthStart, periodTotals } from '../lib/finance';
import { localDay, money, show, type T } from '../lib/i18n';
import { reviewDue, toReview, weeklySummary } from '../lib/reminders';
import { QuickCapture } from '../components/QuickCapture';
import { PocketCards, type PocketCard } from '../components/PocketCards';
import { ReviewCard, WeeklyCard, useNow } from '../components/ReminderCard';
import { SwipeRow } from '../components/SwipeRow';
import { Card, EyeButton, Icon, TxRow } from '../components/ui';

interface Props {
  s: Settings;
  t: T;
  txs: Tx[];
  allTxs: Tx[]; // every pocket: reminders don't depend on the pocket being viewed
  set: (p: Partial<Settings>) => void;
  onReview: (list: Tx[]) => void;
  onLastWeek: () => void;
  opening: number;
  pockets: PocketCard[];
  sel: string;
  onSel: (id: string) => void;
  capture: Omit<Parameters<typeof QuickCapture>[0], 't' | 'target' | 'pockets' | 'examples'>;
  onOpen: (tx: Tx) => void;
  onDelete: (id: string) => void;
  onHide: (hide: boolean) => void;
  onSettings: () => void;
  onPockets: () => void;
  onMove: () => void;
  onHistory: (needs?: boolean) => void;
}

const RECENT = 5;

export function Dashboard({ s, t, txs, allTxs, set, onReview, onLastWeek, opening, pockets, sel, onSel, capture, onOpen, onDelete, onHide, onSettings, onPockets, onMove, onHistory }: Props) {
  const [swiped, setSwiped] = useState('');
  const recent = [...txs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, RECENT);
  const now = useNow();
  // One card at a time: the weekly summary already includes the review.
  const week = weeklySummary(allTxs, s, now);
  const daily = !week && reviewDue(allTxs, s, now);
  const review = toReview(allTxs);
  const reviewed = { reviewSeen: localDay(now) };
  const m = periodTotals(txs, monthStart());
  const today = periodTotals(txs, new Date(now.getFullYear(), now.getMonth(), now.getDate()), new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, -1)).spending;
  const d = debts(txs);
  const needs = txs.filter(x => x.incomplete).length;
  const target = sel === 'all' ? undefined : pockets.find(p => p.id === sel)?.label;

  return (
    <div className="grid grid-cols-1 gap-4 pb-40 md:grid-cols-2 md:items-start md:pb-0">
      <div className="grid grid-cols-1 gap-4">
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">{t.appName}</p>
            <h1 className="truncate text-xl font-bold">{t.hi(s.name)}</h1>
          </div>
          <button onClick={onSettings} aria-label={t.nav.settings} title={t.nav.settings}
            className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-slate-600 shadow-sm ring-1 ring-slate-200 transition hover:text-emerald-700 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800">
            <Icon name="gear" />
          </button>
        </header>

        {week && (
          <WeeklyCard w={week} t={t} lang={s.lang} needs={review.length} onReview={() => onReview(review)}
            onReport={() => { set({ weekSeen: week.key }); onLastWeek(); }} onDone={() => set({ weekSeen: week.key, ...reviewed })} />
        )}
        {daily && <ReviewCard list={review} t={t} onReview={() => { set(reviewed); onReview(review); }} onDone={() => set(reviewed)} />}

        <Card>
          <div className="-me-2 -mt-2 flex min-h-11 items-center gap-1">
            <p className="mut min-w-0 flex-1 truncate text-sm">{t.balance}{target && ` · ${target}`}</p>
            {target && (
              <button onClick={() => onSel('all')} className="link -my-1.5 shrink-0 px-1 py-2 text-sm">{t.allPockets}</button>
            )}
            <EyeButton t={t} onHide={onHide} />
          </div>
          <p data-balance className="text-3xl font-bold tabular-nums"><bdi>{money(balance(txs, opening, sel), t)}</bdi></p>
          <p className="mut mt-1 text-sm">{t.spentToday(money(today, t))}</p>
          {(d.owe > 0 || d.owed > 0) && (
            <div className="mt-2 flex flex-wrap gap-x-4 text-sm">
              {d.owe > 0 && <span className="text-rose-700 dark:text-rose-300">{t.owe}: <bdi>{show(d.owe, t)}</bdi></span>}
              {d.owed > 0 && <span className="text-emerald-700 dark:text-emerald-400">{t.owed}: <bdi>{show(d.owed, t)}</bdi></span>}
            </div>
          )}
          <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-800">
            <p className="mut mb-1.5 text-xs">{t.thisMonth}</p>
            <dl className="grid grid-cols-3 gap-2">
              {([[t.income, m.income, 'text-emerald-700 dark:text-emerald-400'], [t.spending, m.spending, ''], [t.remaining, m.remaining, m.remaining < 0 ? 'text-rose-700 dark:text-rose-300' : '']] as const).map(([label, v, tone]) => (
                <div key={label} className="min-w-0">
                  <dt className="mut text-xs">{label}</dt>
                  <dd className={`truncate font-semibold tabular-nums ${tone}`}><bdi>{show(v, t)}</bdi></dd>
                </div>
              ))}
            </dl>
          </div>
        </Card>

        <QuickCapture t={t} pockets={pockets} target={target} examples={txs.length < 4} {...capture} />

        <PocketCards t={t} pockets={pockets} sel={sel} onSel={onSel} onManage={onPockets} onMove={onMove} />
      </div>

      <div className="grid grid-cols-1 gap-4 md:mt-16">
        {needs > 0 && !week && !daily && (
          <button onClick={() => onHistory(true)}
            className="flex min-h-11 items-center justify-between gap-2 rounded-2xl bg-amber-100 px-4 py-2.5 text-start text-sm font-medium text-amber-900 transition hover:bg-amber-200 dark:bg-amber-950 dark:text-amber-200 dark:hover:bg-amber-900">
            {t.needsCount(needs)}
            <Icon name="next" className="size-4 rtl:-scale-x-100" />
          </button>
        )}
        <Card>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">{t.recent}</h2>
            {txs.length > 0 && <button onClick={() => onHistory()} className="link -my-1 -me-2 px-2 py-2.5 text-sm">{t.showAll}</button>}
          </div>
          {txs.length === 0 && <p className="mut py-6 text-center text-sm">{t.empty}</p>}
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {recent.map(tx => (
              <SwipeRow key={tx.id} t={t} open={swiped === tx.id} onOpen={o => setSwiped(o ? tx.id : '')} onEdit={() => onOpen(tx)} onDelete={() => onDelete(tx.id)}>
                <TxRow tx={tx} t={t} lang={s.lang} pockets={pockets} view={sel} onClick={() => onOpen(tx)} />
              </SwipeRow>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
