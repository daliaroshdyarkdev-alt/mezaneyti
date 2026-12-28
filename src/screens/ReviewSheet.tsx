import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Category, Lang, Method, Tx, TxType } from '../types';
import { CATEGORIES, METHODS, TYPES } from '../types';
import { missingFields, NEEDS_PERSON } from '../lib/finance';
import { localDay, shortDate, type T } from '../lib/i18n';
import { getPhoto } from '../lib/photos';
import { CAT_ICON, Icon } from '../components/ui';

export const Field = ({ label, warn, children }: { label: string; warn?: boolean; children: ReactNode }) => (
  <label className="grid gap-1.5 text-sm font-medium">
    <span className={warn ? 'text-amber-700 dark:text-amber-400' : ''}>{label}{warn && ' •'}</span>
    {children}
  </label>
);

interface Props {
  tx: Tx; t: T; lang: Lang; pockets: { id: string; label: string }[];
  /** Set when this is a new entry read from a receipt, not saved yet. */
  scanned?: { photo: Blob; sure: boolean };
  /** More entries are waiting for details: Save goes on to the next one. */
  left?: number;
  onSave: (tx: Tx) => void; onDelete: (id: string) => void; onClose: () => void;
}

function Photo({ id, blob, t }: { id: string; blob?: Blob; t: T }) {
  const [url, setUrl] = useState('');
  const [big, setBig] = useState(false);
  useEffect(() => {
    let made = '', off = false;
    (blob ? Promise.resolve(blob) : getPhoto(id)).then(b => { if (b && !off) setUrl(made = URL.createObjectURL(b)); }, () => {});
    return () => { off = true; if (made) URL.revokeObjectURL(made); };
  }, [id, blob]);
  if (!url) return null;
  return (
    <button type="button" onClick={() => setBig(!big)} aria-label={t.receiptZoom} title={t.receiptZoom} className="mt-3 block w-full overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
      <img src={url} alt={t.receipt} className={big ? 'w-full' : 'mx-auto max-h-56'} />
    </button>
  );
}

const INCOME_CATS: Category[] = ['salary', 'family', 'other'];

const chip = (on: boolean) => `min-h-11 rounded-xl border-2 px-4 text-sm font-medium transition ${on ? 'border-emerald-700 bg-emerald-50 text-emerald-900 dark:border-emerald-400 dark:bg-emerald-950 dark:text-emerald-100' : 'border-slate-200 hover:border-emerald-500 dark:border-slate-700'}`;

/** A labelled row of one-tap choices. */
function Choices({ label, warn, className, children }: { label: string; warn?: boolean; className: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <p className={`mb-1.5 text-sm font-medium ${warn ? 'text-amber-700 dark:text-amber-400' : 'mut'}`}>{label}{warn && ' •'}</p>
      <div className={className}>{children}</div>
    </div>
  );
}

export function ReviewSheet({ tx, t, lang, pockets, scanned, left = 0, onSave, onDelete, onClose }: Props) {
  const [f, setF] = useState(tx);
  const [more, setMore] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => { if (more) panel.current?.scrollIntoView({ block: 'nearest' }); }, [more]);
  const set = (p: Partial<Tx>) => setF(x => ({ ...x, ...p }));
  const miss = missingFields(f);
  const checkTotal = !!scanned && !scanned.sure && f.amount === tx.amount; // until the user changes it
  const warnAmount = miss.includes('amount') || checkTotal;
  const showCat = f.type === 'expense' || f.type === 'income' || f.type === 'transfer_out';
  // Only categories that fit the type, but always the one already chosen.
  const cats = CATEGORIES.filter(c => c === f.category || (f.type === 'income' ? INCOME_CATS.includes(c) : c !== 'salary'));
  const summary = [t.types[f.type], f.method && t.methods[f.method], shortDate(f.date, lang), f.note].filter(Boolean).join(' · ');

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/50 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-label={scanned ? t.receiptTitle : t.review} onClick={e => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white dark:bg-slate-900 sm:rounded-3xl">
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={e => { e.preventDefault(); onSave({ ...f, person: f.person?.trim() || null }); }}>
          <div className="grid min-h-0 flex-1 grid-cols-1 content-start gap-4 overflow-y-auto p-5 pb-4">
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-lg font-bold">{scanned ? t.receiptTitle : t.review}</h2>
                {left > 0 && <span className="mut text-sm">{t.leftCount(left)}</span>}
              </div>
              {scanned
                ? <p className={`mt-1 text-sm ${scanned.sure ? 'mut' : 'font-medium text-amber-700 dark:text-amber-400'}`}>{scanned.sure ? t.receiptSure : tx.amount ? t.receiptUnsure : t.receiptNoTotal}</p>
                : <p className="mt-1 text-sm mut"><span dir="auto">“{tx.text}”</span></p>}
              {tx.receipt && <Photo id={tx.id} blob={scanned?.photo} t={t} />}
            </div>

            <label className="block text-center">
              <span className={`text-sm font-medium ${warnAmount ? 'text-amber-700 dark:text-amber-400' : 'mut'}`}>{t.amount} ({t.currency}){warnAmount && ' •'}</span>
              <input className={`ph w-full border-b-2 bg-transparent pb-1 text-center text-4xl font-bold tabular-nums outline-none [appearance:textfield] focus:border-emerald-600 [&::-webkit-inner-spin-button]:appearance-none ${warnAmount ? 'border-amber-500' : 'border-slate-300 dark:border-slate-600'}`}
                type="number" inputMode="decimal" min="0" step="0.01" placeholder="0" dir="ltr" value={f.amount ?? ''}
                onChange={e => set({ amount: e.target.value === '' ? null : Number(e.target.value) })} />
            </label>

            {showCat && (
              <Choices label={t.category} warn={miss.includes('category')} className="grid grid-cols-4 gap-2">
                {cats.map(c => (
                  <button key={c} type="button" data-cat={c} aria-pressed={f.category === c} onClick={() => set({ category: f.category === c ? null : c })}
                    className={`${chip(f.category === c)} flex min-w-0 flex-col items-center justify-start gap-0.5 px-1! py-2 text-xs!`}>
                    <span className="text-xl leading-6" aria-hidden>{CAT_ICON[c]}</span>
                    <span className="leading-4">{t.cats[c]}</span>
                  </button>
                ))}
              </Choices>
            )}

            {pockets.length > 1 && (
              <Choices label={f.type === 'internal' ? t.fromPocket : t.pocket} warn={miss.includes('pocket')} className="flex flex-wrap gap-2">
                {pockets.map(p => (
                  <button key={p.id} type="button" data-from={p.id} aria-pressed={f.pocket === p.id} className={chip(f.pocket === p.id)}
                    onClick={() => set({ pocket: p.id, toPocket: f.toPocket === p.id ? f.pocket || undefined : f.toPocket })}>{p.label}</button>
                ))}
              </Choices>
            )}
            {pockets.length > 1 && f.type === 'internal' && (
              <Choices label={t.toPocket} className="flex flex-wrap gap-2">
                {pockets.filter(p => p.id !== f.pocket).map(p => (
                  <button key={p.id} type="button" data-to={p.id} aria-pressed={f.toPocket === p.id} className={chip(f.toPocket === p.id)}
                    onClick={() => set({ toPocket: f.toPocket === p.id ? undefined : p.id })}>{p.label}</button>
                ))}
              </Choices>
            )}

            {NEEDS_PERSON.has(f.type) && (
              <Field label={t.person} warn={miss.includes('person')}>
                <input className="inp" value={f.person ?? ''} onChange={e => set({ person: e.target.value })} dir="auto" />
              </Field>
            )}

            <div ref={panel} className="scroll-mb-4 rounded-xl bg-slate-100 dark:bg-slate-800">
              <button type="button" data-more aria-expanded={more} onClick={() => setMore(!more)} className="flex min-h-12 w-full items-center gap-2 px-3 text-start text-sm">
                <span className="font-semibold">{t.more}</span>
                <span className="mut min-w-0 flex-1 truncate">{!more && summary}</span>
                <Icon name="next" className={`size-5 shrink-0 transition ${more ? '-rotate-90' : 'rotate-90'}`} />
              </button>
              {more && (
                <div className="grid grid-cols-2 gap-3 p-3 pt-1">
                  <Field label={t.type}>
                    <select className="inp" value={f.type} onChange={e => set({ type: e.target.value as TxType })}>
                      {TYPES.map(x => <option key={x} value={x}>{t.types[x]}</option>)}
                    </select>
                  </Field>
                  <Field label={t.method}>
                    <select className="inp" value={f.method ?? ''} onChange={e => set({ method: (e.target.value || null) as Method | null })}>
                      <option value="">{t.none}</option>
                      {METHODS.map(x => <option key={x} value={x}>{t.methods[x]}</option>)}
                    </select>
                  </Field>
                  <Field label={t.date}>
                    <input className="inp min-w-0" type="date" value={localDay(f.date)}
                      onChange={e => e.target.value && set({ date: new Date(`${e.target.value}T12:00`).toISOString() })} />
                  </Field>
                  <Field label={t.note}>
                    <input className="inp" value={f.note ?? ''} onChange={e => set({ note: e.target.value })} dir="auto" />
                  </Field>
                </div>
              )}
            </div>
          </div>

          <div className="flex gap-2 border-t border-slate-200 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] dark:border-slate-800">
            <button className="btn-primary flex-1">{left > 0 ? t.saveNext : t.save}</button>
            <button type="button" onClick={onClose} className="btn-ghost">{t.cancel}</button>
            {!scanned && <button type="button" onClick={() => onDelete(tx.id)} className="btn-ghost text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950">{t.del}</button>}
          </div>
        </form>
      </div>
    </div>
  );
}
