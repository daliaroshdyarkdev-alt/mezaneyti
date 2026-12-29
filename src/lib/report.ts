// Turns a report into files the user can keep: rows for Google Sheets / CSV, and the browser's print-to-PDF.
import type { Category, Tx } from '../types';
import type { Period, Report } from './finance';
import { localDay, type T } from './i18n';
import { ios, installed } from './ios';
import { native } from './native';

type Cell = string | number;

export const fileBase = (kind: Period, r: Report) =>
  `mezaneyti-${kind}-${kind === 'month' ? localDay(r.from).slice(0, 7) : localDay(kind === 'all' ? new Date() : r.from)}`;

/** Extra totals under income/spending/net: pocket transfers, and current balances on the all-time report. */
export function extraTotals(r: Report, kind: Period, t: T, sel: string, pockets: { id: string; label: string }[], balances: Record<string, number>): [string, number][] {
  const out: [string, number][] = [];
  if (r.movedIn) out.push([t.movedIn, r.movedIn]);
  if (r.movedOut) out.push([t.movedOut, r.movedOut]);
  if (kind === 'all') {
    out.push([t.balance, balances[sel]]);
    if (sel === 'all' && pockets.length > 1) {
      for (const p of pockets) out.push([`${t.balance} · ${p.label}`, balances[p.id]]);
      // Entries still waiting for a pocket, so the lines above add up to the total.
      const rest = Math.round((balances.all - pockets.reduce((s, p) => s + balances[p.id], 0)) * 100) / 100;
      if (rest) out.push([t.noPocket, rest]);
    }
  }
  return out;
}

export const sortedCats = (r: Report) => (Object.entries(r.byCat) as [Category, number][]).sort((a, b) => b[1] - a[1]);
export const pct = (v: number, total: number) => (total ? Math.round((v / total) * 100) : 0);

export function reportRows(r: Report, t: T, title: string, period: string, scope: string, extra: [string, number][], pocketOf: (id: string) => string): Cell[][] {
  return [
    [`${t.appName} · ${title}`],
    [period],
    [t.pocket, scope],
    [],
    [t.income, r.income],
    [t.spending, r.spending],
    [t.net, r.remaining],
    ...extra,
    [],
    [t.category, `${t.amount} (${t.currency})`, '%'],
    ...sortedCats(r).map(([c, v]): Cell[] => [t.cats[c], v, `${pct(v, r.spending)}%`]),
    [],
    [t.date, t.type, t.category, t.person, t.method, t.pocket, t.toPocket, `${t.amount} (${t.currency})`, t.youWrote, t.note, t.status],
    ...r.list.map((x: Tx): Cell[] => [
      localDay(x.date), t.types[x.type], x.category ? t.cats[x.category] : '', x.person ?? '', x.method ? t.methods[x.method] : '',
      pocketOf(x.pocket), x.toPocket ? pocketOf(x.toPocket) : '', x.amount ?? '', x.text, x.note ?? '', x.incomplete ? t.needs : '',
    ]),
  ];
}

// Text a user typed must never run as a spreadsheet formula.
const safe = (c: Cell) => (typeof c === 'string' && /^[=+\-@\t\r]/.test(c) ? `'${c}` : String(c));

export const toCsv = (rows: Cell[][]) =>
  rows.map(row => row.map(c => { const v = safe(c); return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; }).join(',')).join('\r\n');

const toTsv = (rows: Cell[][]) => rows.map(row => row.map(c => safe(c).replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');

/** Downloads a text file; on iPhone and in the Android app, opens the share window instead (Drive, WhatsApp, Files…). */
export async function saveFile(name: string, mime: string, text: string) {
  if (native) return native.share(name, mime, text);
  if (ios) {
    const files = [new File([text], name, { type: mime })];
    try {
      if (navigator.canShare?.({ files })) return await navigator.share({ files });
    } catch (e) {
      if ((e as Error).name === 'AbortError') return; // closed by the user
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// The BOM makes spreadsheet apps read the Arabic text as UTF-8.
export const downloadCsv = (rows: Cell[][], name: string) => saveFile(`${name}.csv`, 'text/csv', '\ufeff' + toCsv(rows));

/** Copies the rows as spreadsheet cells, ready to paste into Google Sheets. */
export async function copyForSheets(rows: Cell[][]): Promise<boolean> {
  if (native) { native.copy(toTsv(rows)); return true; }
  try {
    await navigator.clipboard.writeText(toTsv(rows));
    return true;
  } catch {
    return false;
  }
}

/** Opens the print window (Save as PDF). The browser shapes Arabic correctly, which small PDF libraries don't.
 *  Resolves to false if no print window came: some iOS versions ignore printing in installed web apps. */
export async function printPdf(name: string): Promise<boolean> {
  if (native) { native.print(name); return true; }
  let opened = !installed;
  window.addEventListener('beforeprint', () => { opened = true; }, { once: true });
  const old = document.title;
  document.title = name; // becomes the suggested file name
  window.addEventListener('afterprint', () => { document.title = old; }, { once: true });
  window.print();
  if (!opened) await new Promise(ok => setTimeout(ok, 1500));
  if (!opened) document.title = old;
  return opened;
}
