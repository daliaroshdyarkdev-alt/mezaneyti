// Turns a report into files the user can keep: rows for Google Sheets / CSV, and the browser's print-to-PDF.
import type { Category } from '../types';
import type { Period, Report } from './finance';
import { localDay, type T } from './i18n';

type Cell = string | number;

export const fileBase = (kind: Period, r: Report) =>
  `mezaneyti-${kind}-${kind === 'month' ? localDay(r.from).slice(0, 7) : localDay(r.from)}`;

export const sortedCats = (r: Report) => (Object.entries(r.byCat) as [Category, number][]).sort((a, b) => b[1] - a[1]);
export const pct = (v: number, total: number) => (total ? Math.round((v / total) * 100) : 0);

export function reportRows(r: Report, t: T, title: string, period: string, scope: string, pocketOf: (id: string) => string): Cell[][] {
  return [
    [`${t.appName} · ${title}`],
    [period],
    [t.pocket, scope],
    [],
    [t.income, r.income],
    [t.spending, r.spending],
    [t.net, r.remaining],
    [],
    [t.category, `${t.amount} (${t.currency})`, '%'],
    ...sortedCats(r).map(([c, v]): Cell[] => [t.cats[c], v, `${pct(v, r.spending)}%`]),
    [],
    [t.date, t.type, t.category, t.person, t.method, t.pocket, `${t.amount} (${t.currency})`, t.youWrote, t.note, t.status],
    ...r.list.map((x): Cell[] => [
      localDay(x.date), t.types[x.type], x.category ? t.cats[x.category] : '', x.person ?? '', x.method ? t.methods[x.method] : '',
      pocketOf(x.pocket), x.amount ?? '', x.text, x.note ?? '', x.incomplete ? t.needs : '',
    ]),
  ];
}

// Text a user typed must never run as a spreadsheet formula.
const safe = (c: Cell) => (typeof c === 'string' && /^[=+\-@\t\r]/.test(c) ? `'${c}` : String(c));

export const toCsv = (rows: Cell[][]) =>
  rows.map(row => row.map(c => { const v = safe(c); return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; }).join(',')).join('\r\n');

const toTsv = (rows: Cell[][]) => rows.map(row => row.map(c => safe(c).replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');

export function downloadCsv(rows: Cell[][], name: string) {
  // The BOM makes spreadsheet apps read the Arabic text as UTF-8.
  const url = URL.createObjectURL(new Blob(['\ufeff' + toCsv(rows)], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Copies the rows as spreadsheet cells, ready to paste into Google Sheets. */
export async function copyForSheets(rows: Cell[][]): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(toTsv(rows));
    return true;
  } catch {
    return false;
  }
}

/** Opens the print window (Save as PDF). The browser shapes Arabic correctly, which small PDF libraries don't. */
export function printPdf(name: string) {
  const old = document.title;
  document.title = name; // becomes the suggested file name
  window.addEventListener('afterprint', () => { document.title = old; }, { once: true });
  window.print();
}
