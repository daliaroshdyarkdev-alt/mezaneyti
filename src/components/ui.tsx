import type { ReactNode } from 'react';
import type { Category, Lang, Tx, TxType } from '../types';
import { effect } from '../lib/finance';
import { money, shortDate, show, type T } from '../lib/i18n';
import { installed, ios } from '../lib/ios';

export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div className={`rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800 ${className}`}>{children}</div>
);

const PATHS = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  chart: 'M5 20V11M12 20V4M19 20v-6',
  gear: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  send: 'M5 12h14M13 6l6 6-6 6',
  camera: 'M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM12 10.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  pen: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  eyeOff: 'M3 3l18 18M10 5.2A10 10 0 0 1 12 5c6.500 0 10 7 10 7a17 17 0 0 1-3 3.800M6.500 6.600A17 17 0 0 0 2 12s3.500 7 10 7a9.800 9.800 0 0 0 5-1.400M9.900 9.900a3 3 0 0 0 4.200 4.200',
  prev: 'M15 6l-6 6 6 6',
  next: 'M9 6l6 6-6 6',
};
export const Icon = ({ name, className = 'size-5' }: { name: keyof typeof PATHS; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
    <path d={PATHS[name]} />
  </svg>
);

/** Hides or shows every amount on screen, for using the app around other people. */
export const EyeButton = ({ t, onHide }: { t: T; onHide: (hide: boolean) => void }) => (
  <button onClick={() => onHide(!t.hide)} aria-pressed={t.hide} aria-label={t.hideAmounts} title={t.hide ? t.showAmounts : t.hideAmounts}
    className="mut grid size-11 shrink-0 place-items-center rounded-xl transition hover:bg-slate-200 dark:hover:bg-slate-800">
    <Icon name={t.hide ? 'eyeOff' : 'eye'} />
  </button>
);

export const Stat = ({ label, value, t, tone = '' }: { label: string; value: number; t: T; tone?: string }) => (
  <Card className="p-3">
    <p className="text-xs mut">{label}</p>
    <p className={`mt-1 truncate font-semibold tabular-nums ${tone}`}><bdi>{show(value, t)}</bdi></p>
    <p className="text-[11px] mut">{t.currency}</p>
  </Card>
);

export const CAT_ICON: Record<Category, string> = { groceries: '🥬', food: '🍔', transport: '🚕', bills: '💡', rent: '🏠', health: '💊', shopping: '🛍️', fun: '🎬', education: '📚', family: '👨‍👩‍👧', salary: '💼', other: '🧾' };
const TYPE_ICON: Record<TxType, string> = { expense: '🧾', income: '💰', transfer_out: '📤', internal: '🔁', borrow: '🤝', lend: '🤝', repay_out: '↩️', repay_in: '↪️' };

export interface PocketOpt { id: string; label: string }

/** view = the pocket being looked at ('all' or an id): it decides the sign of a pocket transfer. */
export function TxRow({ tx, t, lang, pockets, view, showDate = true, onClick }: { tx: Tx; t: T; lang: Lang; pockets: PocketOpt[]; view: string; showDate?: boolean; onClick: () => void }) {
  const s = effect(tx, view);
  const labelOf = (id: string) => pockets.find(p => p.id === id)?.label ?? t.none;
  const transfer = tx.type === 'internal' && tx.toPocket;
  const label = transfer ? t.transfer(labelOf(tx.pocket), labelOf(tx.toPocket!)) : tx.type === 'expense' && tx.category ? t.cats[tx.category] : t.types[tx.type];
  const icon = tx.category && (tx.type === 'expense' || tx.type === 'income') ? CAT_ICON[tx.category] : TYPE_ICON[tx.type];
  const pocket = view === 'all' && !transfer && tx.pocket && pockets.length > 1 && labelOf(tx.pocket);
  const sub = [pocket, tx.person, tx.method && t.methods[tx.method], showDate && shortDate(tx.date, lang), tx.receipt && '📎'].filter(Boolean).join(' · ');
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 rounded-xl px-1 py-2.5 text-start transition hover:bg-slate-50 dark:hover:bg-slate-800/60">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-lg dark:bg-slate-800">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-medium">{label}</span>
          {tx.incomplete && <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">{t.needs}</span>}
        </span>
        <span className="block truncate text-xs mut">{sub}</span>
      </span>
      <span className={`shrink-0 font-semibold tabular-nums ${s > 0 ? 'text-emerald-700 dark:text-emerald-400' : s < 0 ? '' : 'mut'}`}>
        <bdi>{tx.amount == null ? '—' : `${s > 0 ? '+' : s < 0 ? '−' : ''}${money(tx.amount, t)}`}</bdi>
      </span>
    </button>
  );
}

export function Seg<V extends string>({ value, options, onChange }: { value: V; options: [V, string][]; onChange: (v: V) => void }) {
  return (
    <div className="grid grid-flow-col gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
      {options.map(([v, l]) => (
        <button key={v} onClick={() => onChange(v)} aria-pressed={value === v}
          className={`rounded-lg px-3 py-2 text-sm font-medium transition ${value === v ? 'bg-white shadow-sm dark:bg-slate-700' : 'mut'}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

/** All / one pocket switcher, shared by Home and Reports. */
export function PocketChips({ t, pockets, sel, onSel }: { t: T; pockets: { id: string; label: string }[]; sel: string; onSel: (id: string) => void }) {
  if (pockets.length < 2) return null;
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label={t.pocketsTitle}>
      {[{ id: 'all', label: t.all }, ...pockets].map(p => (
        <button key={p.id} role="tab" aria-selected={sel === p.id} onClick={() => onSel(p.id)}
          className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition ${sel === p.id ? 'bg-emerald-700 text-white shadow-sm' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-emerald-500 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800'}`}>
          {p.label}
        </button>
      ))}
    </div>
  );
}

export const Label = ({ children }: { children: ReactNode }) => <p className="mb-2 text-sm font-medium mut">{children}</p>;

export const Switch = ({ name, label, hint, on, disabled, onChange }: { name: string; label: string; hint: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) => (
  <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
    <span><span className="block font-medium">{label}</span><span className="mut block text-xs">{hint}</span></span>
    <input type="checkbox" name={name} checked={on} disabled={disabled} onChange={e => onChange(e.target.checked)} className="size-6 shrink-0 accent-emerald-700" />
  </label>
);

/** A button that asks for a backup file. */
export const FilePick = ({ label, className, onFile }: { label: string; className: string; onFile: (file: File) => void }) => (
  <label className={`${className} relative cursor-pointer focus-within:ring-2 focus-within:ring-emerald-600`}>
    {label}
    <input type="file" accept=".json,application/json" className="sr-only" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
  </label>
);

/** How to install on iPhone. Shown only in an iPhone browser, never inside the installed app. */
export const InstallSteps = ({ t, note }: { t: T; note: string }) => ios && !installed ? (
  <Card className="grid gap-2 text-sm">
    <p className="font-semibold">📲 {t.iosTitle}</p>
    <ol className="grid list-decimal gap-1 ps-5">{t.iosSteps.map(x => <li key={x}>{x}</li>)}</ol>
    <p className="mut text-xs">{note}</p>
  </Card>
) : null;
