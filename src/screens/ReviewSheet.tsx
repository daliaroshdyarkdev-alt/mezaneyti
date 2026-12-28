import { useState, type ReactNode } from 'react';
import type { Category, Method, Tx, TxType } from '../types';
import { CATEGORIES, METHODS, TYPES } from '../types';
import { missingFields, NEEDS_PERSON } from '../lib/finance';
import { localDay, type T } from '../lib/i18n';

export const Field = ({ label, warn, children }: { label: string; warn?: boolean; children: ReactNode }) => (
  <label className="grid gap-1.5 text-sm font-medium">
    <span className={warn ? 'text-amber-600 dark:text-amber-400' : ''}>{label}{warn && ' •'}</span>
    {children}
  </label>
);

interface Props {
  tx: Tx; t: T; pockets: { id: string; label: string }[];
  onSave: (tx: Tx) => void; onDelete: (id: string) => void; onClose: () => void;
}

export function ReviewSheet({ tx, t, pockets, onSave, onDelete, onClose }: Props) {
  const [f, setF] = useState(tx);
  const set = (p: Partial<Tx>) => setF(x => ({ ...x, ...p }));
  const miss = missingFields(f);
  const showCat = f.type === 'expense' || f.type === 'income' || f.type === 'transfer_out';

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/50 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-label={t.review} onClick={e => e.stopPropagation()}
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 pb-8 dark:bg-slate-900 sm:rounded-3xl">
        <h2 className="text-lg font-bold">{t.review}</h2>
        <p className="mt-1 text-sm text-slate-500">{t.youWrote}: <span dir="auto">“{tx.text}”</span></p>

        <form className="mt-4 grid gap-3" onSubmit={e => { e.preventDefault(); onSave({ ...f, person: f.person?.trim() || null }); }}>
          {pockets.length > 1 && (
            <Field label={f.type === 'internal' ? t.fromPocket : t.pocket} warn={miss.includes('pocket')}>
              <select className="inp" value={f.pocket} onChange={e => set({ pocket: e.target.value, toPocket: f.toPocket === e.target.value ? f.pocket || undefined : f.toPocket })}>
                {f.pocket === '' && <option value="">{t.none}</option>}
                {pockets.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </Field>
          )}
          {pockets.length > 1 && f.type === 'internal' && (
            <Field label={t.toPocket}>
              <select className="inp" value={f.toPocket ?? ''} onChange={e => set({ toPocket: e.target.value || undefined })}>
                <option value="">{t.none}</option>
                {pockets.filter(p => p.id !== f.pocket).map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </Field>
          )}
          <Field label={t.type}>
            <select className="inp" value={f.type} onChange={e => set({ type: e.target.value as TxType })}>
              {TYPES.map(x => <option key={x} value={x}>{t.types[x]}</option>)}
            </select>
          </Field>
          <Field label={t.amount} warn={miss.includes('amount')}>
            <input className="inp" type="number" inputMode="decimal" min="0" step="0.01" value={f.amount ?? ''}
              onChange={e => set({ amount: e.target.value === '' ? null : Number(e.target.value) })} />
          </Field>
          {showCat && (
            <Field label={t.category} warn={miss.includes('category')}>
              <select className="inp" value={f.category ?? ''} onChange={e => set({ category: (e.target.value || null) as Category | null })}>
                <option value="">{t.none}</option>
                {CATEGORIES.map(x => <option key={x} value={x}>{t.cats[x]}</option>)}
              </select>
            </Field>
          )}
          {NEEDS_PERSON.has(f.type) && (
            <Field label={t.person} warn={miss.includes('person')}>
              <input className="inp" value={f.person ?? ''} onChange={e => set({ person: e.target.value })} dir="auto" />
            </Field>
          )}
          <Field label={t.method}>
            <select className="inp" value={f.method ?? ''} onChange={e => set({ method: (e.target.value || null) as Method | null })}>
              <option value="">{t.none}</option>
              {METHODS.map(x => <option key={x} value={x}>{t.methods[x]}</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t.date}>
              <input className="inp" type="date" value={localDay(f.date)}
                onChange={e => e.target.value && set({ date: new Date(`${e.target.value}T12:00`).toISOString() })} />
            </Field>
            <Field label={t.note}>
              <input className="inp" value={f.note ?? ''} onChange={e => set({ note: e.target.value })} dir="auto" />
            </Field>
          </div>
          <div className="mt-2 flex gap-2">
            <button className="btn-primary flex-1">{t.save}</button>
            <button type="button" onClick={onClose} className="btn-ghost">{t.cancel}</button>
            <button type="button" onClick={() => onDelete(tx.id)} className="btn-ghost text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950">{t.del}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
