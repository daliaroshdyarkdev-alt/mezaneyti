// Which reminder card is due on Home. Pure date and money rules, so notifications can reuse them later.
import type { Pocket, Settings, Tx } from '../types';
import { inPocket, monthStart, periodTotals, report } from './finance';
import { localDay } from './i18n';
import { pct, sortedCats } from './report';

/** The daily review shows from this hour (local time). */
export const REVIEW_HOUR = 20;

/** Entries with something missing, newest first (the order they are reviewed in). */
export const toReview = (txs: Tx[]) => txs.filter(x => x.incomplete).sort((a, b) => b.date.localeCompare(a.date));

/** Last full week (Saturday to Friday), shown from Saturday until dismissed. Null when off, seen, or nothing was recorded. */
export function weeklySummary(txs: Tx[], s: Settings, now = new Date()) {
  if (s.weeklyOff) return null;
  const week = report(txs, 'week', -1, 'all', now);
  const key = localDay(week.from);
  if (s.weekSeen === key || week.list.length === 0) return null;
  const before = report(txs, 'week', -2, 'all', now);
  const used = s.pockets
    .filter((p): p is Pocket & { limit: number } => !!p.limit)
    .map(p => ({ pocket: p, spent: periodTotals(txs.filter(x => inPocket(x, p.id)), monthStart(now)).spending })) // same sum as the pocket cards
    .sort((a, b) => b.spent / b.pocket.limit - a.spent / a.pocket.limit);
  return {
    key, from: week.from, to: week.to, spending: week.spending, income: week.income,
    /** Change in % against the week before; null when that week had no spending to compare with. */
    change: before.spending > 0 ? pct(week.spending - before.spending, before.spending) : null,
    top: sortedCats(week)[0] ?? null,
    limit: used[0] ?? null, // the pocket closest to its limit this month
  };
}
export type Weekly = NonNullable<ReturnType<typeof weeklySummary>>;

/** In the evening, when something needs details and today's card wasn't dismissed. */
export const reviewDue = (txs: Tx[], s: Settings, now = new Date()) =>
  !s.dailyOff && now.getHours() >= REVIEW_HOUR && s.reviewSeen !== localDay(now) && txs.some(x => x.incomplete);
