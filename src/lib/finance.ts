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

export const balance = (txs: Tx[], opening: number) => r2(txs.reduce((s, t) => s + signed(t), opening));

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

export function weekly(txs: Tx[], now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  const days = Array.from({ length: 7 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  const perDay = days.map(d => periodTotals(txs, d, new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, -1)).spending);
  return { start, days, perDay, ...periodTotals(txs, start) };
}
