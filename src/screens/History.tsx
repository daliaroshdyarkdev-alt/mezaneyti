import { useState } from 'react';
import type { Lang, Tx } from '../types';
import { isSpending, periodTotals } from '../lib/finance';
import { money, shortDate, type T } from '../lib/i18n';
import { norm } from '../lib/parser';
import { SwipeRow, swipeSeen } from '../components/SwipeRow';
import { Card, EyeButton, Icon, PocketChips, Seg, TxRow, type PocketOpt } from '../components/ui';

interface Props {
  t: T; lang: Lang; txs: Tx[]; pockets: PocketOpt[]; sel: string; startNeeds: boolean;
  onSel: (id: string) => void; /** `rest`: the entries after it that also need details, to finish one after the other. */
  onOpen: (tx: Tx, rest: string[]) => void;
  onDelete: (id: string) => void; onHide: (hide: boolean) => void; onBack: () => void;
}

const PAGE = 60;
type Kind = keyof T['kinds'];
const kindOf = (x: Tx): Kind => (isSpending(x.type) ? 'out' : x.type === 'income' ? 'in' : 'other');

/** Every transaction, newest first, grouped by day. */
export function History({ t, lang, txs, pockets, sel, startNeeds, onSel, onOpen, onDelete, onHide, onBack }: Props) {
  const [q, setQ] = useState('');
  const [needs, setNeeds] = useState(startNeeds);
  const [kind, setKind] = useState<Kind>('all');
  const [swiped, setSwiped] = useState('');
  const [max, setMax] = useState(PAGE);

  const words = norm(q).split(/\s+/).filter(Boolean);
  const labelOf = (id?: string) => pockets.find(p => p.id === id)?.label;
  const haystack = (x: Tx) => norm([x.text, x.note, x.person, x.amount, t.types[x.type], x.category && t.cats[x.category], x.method && t.methods[x.method], labelOf(x.pocket), labelOf(x.toPocket)].filter(v => v != null).join(' '));
  const found = txs
    .filter(x => (!needs || x.incomplete) && (kind === 'all' || kindOf(x) === kind) && (!words.length || words.every(w => haystack(x).includes(w))))
    .sort((a, b) => b.date.localeCompare(a.date));

  const days: { key: string; list: Tx[] }[] = [];
  for (const x of found.slice(0, max)) {
    const key = new Date(x.date).toDateString();
    if (days[days.length - 1]?.key === key) days[days.length - 1].list.push(x);
    else days.push({ key, list: [x] });
  }
  const open = (x: Tx) => onOpen(x, needs ? found.slice(found.indexOf(x) + 1).map(y => y.id) : []);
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
        <h1 className="min-w-0 flex-1 truncate text-2xl font-bold">{t.allTx}</h1>
        <EyeButton t={t} onHide={onHide} />
      </div>
      <input type="search" className="inp" value={q} onChange={e => { setQ(e.target.value); setMax(PAGE); }} placeholder={t.searchPh} aria-label={t.searchPh} dir="auto" />
      <PocketChips t={t} pockets={pockets} sel={sel} onSel={id => { onSel(id); setMax(PAGE); }} />
      <div role="group" aria-label={t.filterKind}>
        <Seg value={kind} onChange={k => { setKind(k); setMax(PAGE); }} options={(Object.keys(t.kinds) as Kind[]).map(k => [k, t.kinds[k]])} />
      </div>
      {(needs || txs.some(x => x.incomplete)) && (
        <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={needs} onChange={e => { setNeeds(e.target.checked); setMax(PAGE); }} className="size-5 accent-emerald-700" />
          {t.onlyNeeds}
        </label>
      )}
      {days.length === 0 && <p className="mut py-8 text-center text-sm">{txs.length === 0 ? t.empty : needs && !q && kind === 'all' ? t.nothingNeeds : t.noMatch}</p>}
      {days.length > 0 && !swipeSeen() && <p className="mut text-xs md:hidden">{t.swipeHint}</p>}
      {days.map(({ key, list }) => {
        const spent = daySpent(key);
        return (
          <section key={key}>
            <div className="mut mb-1.5 flex items-baseline justify-between gap-2 px-1 text-sm">
              <h2 className="font-medium">{dayName(key)}</h2>
              {spent > 0 && <span>{t.spentDay(money(spent, t))}</span>}
            </div>
            <Card className="divide-y divide-slate-100 py-1 dark:divide-slate-800">
              {list.map(tx => (
                <SwipeRow key={tx.id} t={t} open={swiped === tx.id} onOpen={o => setSwiped(o ? tx.id : '')} onEdit={() => open(tx)} onDelete={() => onDelete(tx.id)}>
                  <TxRow tx={tx} t={t} lang={lang} pockets={pockets} view={sel} showDate={false} onClick={() => open(tx)} />
                </SwipeRow>
              ))}
            </Card>
          </section>
        );
      })}
      {found.length > max && <button onClick={() => setMax(max + PAGE)} className="link py-3 text-sm">{t.showMore}</button>}
    </div>
  );
}
