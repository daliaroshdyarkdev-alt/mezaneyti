import { useState } from 'react';
import type { Lang, Tx } from '../types';
import { periodTotals } from '../lib/finance';
import { money, shortDate, type T } from '../lib/i18n';
import { norm } from '../lib/parser';
import { Card, Icon, PocketChips, TxRow, type PocketOpt } from '../components/ui';

interface Props {
  t: T; lang: Lang; txs: Tx[]; pockets: PocketOpt[]; sel: string; startNeeds: boolean;
  onSel: (id: string) => void; onOpen: (tx: Tx) => void; onBack: () => void;
}

const PAGE = 60;

/** Every transaction, newest first, grouped by day. */
export function History({ t, lang, txs, pockets, sel, startNeeds, onSel, onOpen, onBack }: Props) {
  const [q, setQ] = useState('');
  const [needs, setNeeds] = useState(startNeeds);
  const [max, setMax] = useState(PAGE);

  const words = norm(q).split(/\s+/).filter(Boolean);
  const labelOf = (id?: string) => pockets.find(p => p.id === id)?.label;
  const haystack = (x: Tx) => norm([x.text, x.note, x.person, x.amount, t.types[x.type], x.category && t.cats[x.category], x.method && t.methods[x.method], labelOf(x.pocket), labelOf(x.toPocket)].filter(v => v != null).join(' '));
  const found = txs
    .filter(x => (!needs || x.incomplete) && (!words.length || words.every(w => haystack(x).includes(w))))
    .sort((a, b) => b.date.localeCompare(a.date));

  const days: { key: string; list: Tx[] }[] = [];
  for (const x of found.slice(0, max)) {
    const key = new Date(x.date).toDateString();
    if (days[days.length - 1]?.key === key) days[days.length - 1].list.push(x);
    else days.push({ key, list: [x] });
  }
  const now = new Date();
  const dayName = (key: string) =>
    key === now.toDateString() ? t.today
      : key === new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).toDateString() ? t.yesterday
        : shortDate(key, lang, { weekday: 'long', day: 'numeric', month: 'long', ...(new Date(key).getFullYear() !== now.getFullYear() && { year: 'numeric' }) });
  // Totals use the whole day, even when the page cuts it short.
  const daySpent = (key: string) => periodTotals(found.filter(x => new Date(x.date).toDateString() === key), new Date(0)).spending;

  return (
    <div className="mx-auto grid max-w-xl grid-cols-1 gap-4">
      <div className="flex items-center gap-1">
        <button onClick={onBack} aria-label={t.back} title={t.back}
          className="-ms-2 grid size-11 shrink-0 place-items-center rounded-xl text-slate-600 transition hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800">
          <Icon name="prev" className="size-5 rtl:-scale-x-100" />
        </button>
        <h1 className="text-2xl font-bold">{t.allTx}</h1>
      </div>
      <input type="search" className="inp" value={q} onChange={e => { setQ(e.target.value); setMax(PAGE); }} placeholder={t.searchPh} aria-label={t.searchPh} dir="auto" />
      <PocketChips t={t} pockets={pockets} sel={sel} onSel={id => { onSel(id); setMax(PAGE); }} />
      {(needs || txs.some(x => x.incomplete)) && (
        <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={needs} onChange={e => { setNeeds(e.target.checked); setMax(PAGE); }} className="size-5 accent-emerald-700" />
          {t.onlyNeeds}
        </label>
      )}
      {days.length === 0 && <p className="mut py-8 text-center text-sm">{txs.length === 0 ? t.empty : needs && !q ? t.nothingNeeds : t.noMatch}</p>}
      {days.map(({ key, list }) => {
        const spent = daySpent(key);
        return (
          <section key={key}>
            <div className="mut mb-1.5 flex items-baseline justify-between gap-2 px-1 text-sm">
              <h2 className="font-medium">{dayName(key)}</h2>
              {spent > 0 && <span>{t.spentDay(money(spent, t))}</span>}
            </div>
            <Card className="divide-y divide-slate-100 py-1 dark:divide-slate-800">
              {list.map(tx => <TxRow key={tx.id} tx={tx} t={t} lang={lang} pockets={pockets} view={sel} showDate={false} onClick={() => onOpen(tx)} />)}
            </Card>
          </section>
        );
      })}
      {found.length > max && <button onClick={() => setMax(max + PAGE)} className="link py-3 text-sm">{t.showMore}</button>}
    </div>
  );
}
