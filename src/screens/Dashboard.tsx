import { useState } from 'react';
import type { Settings, Tx } from '../types';
import { balance, debts, monthStart, periodTotals } from '../lib/finance';
import { money, num, type T } from '../lib/i18n';
import { QuickCapture } from '../components/QuickCapture';
import { Card, Icon, Stat, TxRow } from '../components/ui';

export interface PocketOpt { id: string; label: string }

interface Props {
  s: Settings;
  t: T;
  txs: Tx[];
  opening: number;
  pockets: PocketOpt[];
  sel: string;
  onSel: (id: string) => void;
  capture: Omit<Parameters<typeof QuickCapture>[0], 't' | 'lang' | 'target' | 'pockets'>;
  onOpen: (tx: Tx) => void;
  onSettings: () => void;
}

export function Dashboard({ s, t, txs, opening, pockets, sel, onSel, capture, onOpen, onSettings }: Props) {
  const [all, setAll] = useState(false);
  const sorted = [...txs].sort((a, b) => b.date.localeCompare(a.date));
  const shown = all ? sorted : sorted.slice(0, 6);
  const bal = balance(txs, opening);
  const m = periodTotals(txs, monthStart());
  const d = debts(txs);
  const multi = pockets.length > 1;
  const labelOf = (id: string) => pockets.find(p => p.id === id)?.label ?? '';

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
      <div className="grid grid-cols-1 gap-4">
        <header className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">{t.appName}</p>
            <h1 className="text-2xl font-bold">{t.hi(s.name)}</h1>
          </div>
          <button onClick={onSettings} aria-label={t.nav.settings} title={t.nav.settings}
            className="grid size-10 place-items-center rounded-xl bg-white text-slate-600 shadow-sm ring-1 ring-slate-200 transition hover:text-emerald-700 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800">
            <Icon name="gear" />
          </button>
        </header>

        {multi && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label={t.pocketsTitle}>
            {[{ id: 'all', label: t.all }, ...pockets].map(p => (
              <button key={p.id} role="tab" aria-selected={sel === p.id} onClick={() => onSel(p.id)}
                className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition ${sel === p.id ? 'bg-emerald-600 text-white shadow-sm' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-emerald-500 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800'}`}>
                {p.label}
              </button>
            ))}
          </div>
        )}

        <QuickCapture t={t} lang={s.lang} pockets={pockets} target={multi && sel !== 'all' ? labelOf(sel) : undefined} {...capture} />

        <Card>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.balance}{multi && sel !== 'all' && ` · ${labelOf(sel)}`}</p>
          <p className="mt-1 text-3xl font-bold tabular-nums"><bdi>{money(bal, t)}</bdi></p>
          {(d.owe > 0 || d.owed > 0) && (
            <div className="mt-3 flex gap-4 text-sm">
              {d.owe > 0 && <span className="text-rose-600 dark:text-rose-400">{t.owe}: <bdi>{num(d.owe)}</bdi></span>}
              {d.owed > 0 && <span className="text-emerald-600 dark:text-emerald-400">{t.owed}: <bdi>{num(d.owed)}</bdi></span>}
            </div>
          )}
        </Card>

        <div>
          <p className="mb-2 text-sm font-medium text-slate-500 dark:text-slate-400">{t.thisMonth}</p>
          <div className="grid grid-cols-3 gap-3">
            <Stat label={t.income} value={m.income} t={t} tone="text-emerald-600 dark:text-emerald-400" />
            <Stat label={t.spending} value={m.spending} t={t} />
            <Stat label={t.remaining} value={m.remaining} t={t} tone={m.remaining < 0 ? 'text-rose-600' : ''} />
          </div>
        </div>
      </div>

      <Card className="md:mt-12">
        <h2 className="mb-1 font-semibold">{t.recent}</h2>
        {sorted.length === 0 && <p className="py-6 text-center text-sm text-slate-500">{t.empty}</p>}
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {shown.map(tx => (
            <TxRow key={tx.id} tx={tx} t={t} lang={s.lang} pocket={multi && sel === 'all' ? labelOf(tx.pocket) : undefined} onClick={() => onOpen(tx)} />
          ))}
        </div>
        {sorted.length > 6 && (
          <button onClick={() => setAll(!all)} className="btn-ghost mt-1 w-full text-sm text-emerald-700 dark:text-emerald-400">
            {all ? t.showLess : t.showAll}
          </button>
        )}
      </Card>
    </div>
  );
}
