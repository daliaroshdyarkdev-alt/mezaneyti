// What the Android widget and notifications show while the app is closed. All sums are done here, in the same
// code as the rest of the app; Java only displays the text.
import type { State } from './store';
import { monthStart, periodTotals } from './finance';
import { dict, localDay, money, num } from './i18n';
import { REVIEW_HOUR, reviewDue, toReview, weeklySummary } from './reminders';

const WEEKLY_HOUR = 10;
const EVENINGS = 3; // stop after a few unanswered evenings rather than nagging forever

export function snapshot({ settings: s, txs }: State, now = new Date()) {
  const t = { ...dict[s.lang], hide: !!s.hide };
  const at = (days: number, hour: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour);
  const notes: { at: number; title: string; text: string; open: string }[] = [];

  let sat = at((6 - now.getDay() + 7) % 7, WEEKLY_HOUR);
  if (sat <= now) sat = new Date(sat.getFullYear(), sat.getMonth(), sat.getDate() + 7, WEEKLY_HOUR);
  const week = weeklySummary(txs, s, sat);
  const needs = toReview(txs).length;
  if (week) {
    const text = [t.weekSpent(money(week.spending, t)), week.change != null && t.weekChange(week.change), needs > 0 && t.reviewCount(needs)];
    notes.push({ at: sat.getTime(), title: t.weekTitle, text: text.filter(Boolean).join('\n'), open: t.openReport });
  }
  for (let i = 0; i < EVENINGS; i++) {
    const evening = at(i, REVIEW_HOUR);
    if (evening <= now || !reviewDue(txs, s, evening)) continue;
    if (week && localDay(evening) === localDay(sat)) continue; // that day's summary already says it
    notes.push({ at: evening.getTime(), title: t.reviewCount(needs), text: t.reviewText, open: t.reviewNow });
  }

  const today = periodTotals(txs, at(0, 0), new Date(at(1, 0).getTime() - 1)).spending;
  return {
    dark: s.theme === 'dark',
    widget: {
      rtl: s.lang === 'ar',
      amounts: !!s.widgetAmounts && !s.hide,
      day: localDay(now), month: localDay(now).slice(0, 7),
      today: `${num(today)} ${t.currency}`, zero: `${num(0)} ${t.currency}`, left: `${num(periodTotals(txs, monthStart(now)).remaining)} ${t.currency}`,
      labels: { title: t.appName, today: t.widgetToday, left: t.widgetLeft, voice: t.widgetVoice, receipt: t.receipt, type: t.widgetType, add: t.widgetAdd },
    },
    words: { unlock: t.unlock, locked: t.lockedTitle, channel: t.reminders, ok: t.ok, cancel: t.cancel },
    notes,
  };
}
