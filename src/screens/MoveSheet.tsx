import { useState } from 'react';
import { show, type T } from '../lib/i18n';
import type { PocketOpt } from '../components/ui';
import { Field } from './ReviewSheet';

interface Props {
  t: T; pockets: PocketOpt[]; balances: Record<string, number>; from: string;
  onMove: (from: string, to: string, amount: number) => void; onClose: () => void;
}

/** Move money from one pocket to another. */
export function MoveSheet({ t, pockets, balances, from: initial, onMove, onClose }: Props) {
  const [from, setFrom] = useState(initial);
  const [to, setTo] = useState(pockets.find(p => p.id !== initial)!.id);
  const [amount, setAmount] = useState('');
  const n = Math.round(Number(amount) * 100) / 100;
  const options = pockets.map(p => <option key={p.id} value={p.id}>{p.label} ({show(balances[p.id], t)} {t.currency})</option>);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/50 sm:items-center" onClick={onClose}>
      <form role="dialog" aria-label={t.moveMoney} onClick={e => e.stopPropagation()} onSubmit={e => { e.preventDefault(); if (n > 0) onMove(from, to, n); }}
        className="grid w-full max-w-md grid-cols-1 gap-3 rounded-t-3xl bg-white p-5 pb-8 dark:bg-slate-900 sm:rounded-3xl">
        <h2 className="text-lg font-bold">{t.moveMoney}</h2>
        <Field label={t.fromPocket}>
          <select className="inp" value={from} onChange={e => { if (e.target.value === to) setTo(from); setFrom(e.target.value); }}>{options}</select>
        </Field>
        <Field label={t.toPocket}>
          <select className="inp" value={to} onChange={e => { if (e.target.value === from) setFrom(to); setTo(e.target.value); }}>{options}</select>
        </Field>
        <Field label={`${t.amount} (${t.currency})`}>
          <input className="inp" type="number" inputMode="decimal" min="0.01" step="0.01" required autoFocus value={amount} onChange={e => setAmount(e.target.value)} />
        </Field>
        <div className="mt-2 flex gap-2">
          <button className="btn-primary flex-1" disabled={!(n > 0)}>{t.moveSave}</button>
          <button type="button" onClick={onClose} className="btn-ghost">{t.cancel}</button>
        </div>
      </form>
    </div>
  );
}
