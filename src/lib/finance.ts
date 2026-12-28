// Deterministic money math. No AI is ever involved in these numbers.
import type { Draft, Field, Tx, TxType } from '../types';

const IN = new Set<TxType>(['income', 'borrow', 'repay_in']);
const OUT = new Set<TxType>(['expense', 'transfer_out', 'lend', 'repay_out']);
// 'internal' (between the user's own accounts) is in neither set: it never moves the balance or spending.
export const NEEDS_PERSON = new Set<TxType>(['transfer_out', 'borrow', 'lend', 'repay_out', 'repay_in']);
export const isSpending = (t: TxType) => t === 'expense' || t === 'transfer_out';

const r2 = (n: number) => Math.round(n * 100) / 100;
const amt = (t: Tx) => t.amount ?? 0;

export function missingFields(d: Draft & { pocket?: string }): Field[] {
  const m: Field[] = [];
  if (!d.amount || d.amount <= 0) m.push('amount');
  if (d.type === 'expense' && !d.category) m.push('category');
  if (NEEDS_PERSON.has(d.type) && !d.person?.trim()) m.push('person');
  if (d.pocket === '') m.push('pocket');
  return m;
}

/** +amount for money in, -amount for money out, 0 for internal transfers. */
export const signed = (t: Tx) => (IN.has(t.type) ? amt(t) : OUT.has(t.type) ? -amt(t) : 0);

const isTransfer = (t: Tx) => t.type === 'internal' && !!t.toPocket;

/** Does an entry belong to a pocket's view? A transfer belongs to both of its pockets. */
export const inPocket = (t: Tx, id: string) => t.pocket === id || (isTransfer(t) && t.toPocket === id);

/** What an entry does to the balance being viewed: a pocket transfer is 0 overall, - in its source and + in its target. */
export function effect(t: Tx, view = 'all') {
  if (!isTransfer(t)) return view === 'all' || t.pocket === view ? signed(t) : 0;
  if (view === 'all' || !t.pocket) return 0; // source still undecided: move nothing yet
  return view === t.pocket ? -amt(t) : view === t.toPocket ? amt(t) : 0;
}

export const balance = (txs: Tx[], opening: number, view = 'all') => r2(txs.reduce((s, t) => s + effect(t, view), opening));

export function periodTotals(txs: Tx[], from: Date, to = new Date(8.64e15)) {
  let income = 0, spending = 0;
  const byCat: Record<string, number> = {};
  for (const t of txs) {
    const d = new Date(t.date);
    if (t.amount == null || d < from || d > to) continue;
    if (t.type === 'income') income += amt(t);
    else if (isSpending(t.type)) {
      spending += amt(t);
      const c = t.category ?? 'other';
      byCat[c] = r2((byCat[c] ?? 0) + amt(t));
    }
  }
  return { income: r2(income), spending: r2(spending), remaining: r2(income - spending), byCat };
}

export function debts(txs: Tx[]) {
  let owe = 0, owed = 0;
  for (const t of txs) {
    if (t.type === 'borrow') owe += amt(t);
    if (t.type === 'repay_out') owe -= amt(t);
    if (t.type === 'lend') owed += amt(t);
    if (t.type === 'repay_in') owed -= amt(t);
  }
  return { owe: r2(Math.max(owe, 0)), owed: r2(Math.max(owed, 0)) };
}

export const monthStart = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), 1);

export type Period = 'week' | 'month' | 'all';
const MAX_MONTHS = 24;

/** Local start and end of a calendar week (Saturday to Friday, as in Egypt) or month. offset 0 = current, -1 = previous. */
export function periodRange(kind: 'week' | 'month', offset: number, now = new Date()) {
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  if (kind === 'month') return { from: new Date(y, m + offset, 1), to: new Date(y, m + offset + 1, 1, 0, 0, 0, -1) };
  const sat = d - ((now.getDay() + 1) % 7) + offset * 7;
  return { from: new Date(y, m, sat), to: new Date(y, m, sat + 7, 0, 0, 0, -1) };
}

/** First to last entry, always including today. */
function fullRange(txs: Tx[], now: Date) {
  const times = [now.getTime(), ...txs.map(t => new Date(t.date).getTime())];
  const a = new Date(times.reduce((x, y) => Math.min(x, y))), b = new Date(times.reduce((x, y) => Math.max(x, y)));
  return { from: new Date(a.getFullYear(), a.getMonth(), a.getDate()), to: new Date(b.getFullYear(), b.getMonth(), b.getDate() + 1, 0, 0, 0, -1) };
}

/** view = 'all' or a pocket id; txs must already be limited to that view. */
export function report(txs: Tx[], kind: Period, offset: number, view = 'all', now = new Date()) {
  const { from, to } = kind === 'all' ? fullRange(txs, now) : periodRange(kind, offset, now);
  const list = txs
    .filter(t => { const d = new Date(t.date); return d >= from && d <= to; })
    .sort((a, b) => a.date.localeCompare(b.date));

  // Chart bars: one per day, or one per month (latest 24) for the all-time report.
  const bars: { date: Date; spending: number }[] = [];
  const bar = (start: Date, next: Date) => bars.push({ date: start, spending: periodTotals(list, start, new Date(next.getTime() - 1)).spending });
  if (kind === 'all') {
    const months = Math.min(MAX_MONTHS, (to.getFullYear() - from.getFullYear()) * 12 + to.getMonth() - from.getMonth() + 1);
    for (let i = months - 1; i >= 0; i--) bar(new Date(to.getFullYear(), to.getMonth() - i, 1), new Date(to.getFullYear(), to.getMonth() - i + 1, 1));
  } else {
    for (let d = from; d <= to;) { const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1); bar(d, next); d = next; }
  }

  let movedIn = 0, movedOut = 0;
  for (const t of list) if (isTransfer(t)) { const e = effect(t, view); if (e > 0) movedIn += e; else movedOut -= e; }
  return { from, to, list, bars, movedIn: r2(movedIn), movedOut: r2(movedOut), noAmount: list.filter(t => t.amount == null).length, ...periodTotals(list, from, to) };
}
export type Report = ReturnType<typeof report>;
