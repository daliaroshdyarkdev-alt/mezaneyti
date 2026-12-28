// Finds the total, date, shop and category in a receipt's text. Rule-based and deterministic, no AI.
import type { Category, Method } from '../types';
import { categoriesIn, norm } from './parser';

export interface ReceiptData {
  amount: number | null;
  /** The total was confirmed by other numbers on the receipt (cash minus change, sum of items...). */
  sure: boolean;
  date: Date | null;
  shop: string;
  category: Category | null;
  method: Method | null;
}

/** Edit distance, to recognise labels the photo reader got slightly wrong ("الاثقالي" for "الاجمالي"). */
function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

type Label = 'sub' | 'discount' | 'tax' | 'service' | 'total' | 'change' | 'card' | 'paid';
// Checked in this order: "sub total" before "total", "total vat" before "total". Words are already normalized.
const LABELS: [Label, RegExp, string[]][] = [
  ['sub', /sub\s*-?total|before (tax|vat)|قبل الضريبه/, ['المجموع']],
  ['discount', /discount|خصم|saving/, []],
  ['tax', /(^|[^a-z])(vat|tax)(?![a-z])|ضريبه|القيمه المضافه/, []],
  ['service', /service|(^|\s)خدمه/, []],
  ['total', /(^|[^a-z])(grand\s*total|total|net\s*(amount|total)?|amount\s*due|balance\s*due)(?![a-z])|اجمالي|الصافي|المطلوب|المستحق/, ['الاجمالي', 'الصافي', 'المطلوب']],
  ['change', /(^|[^a-z])change(?![a-z])|الباقي|المتبقي/, ['الباقي']],
  ['card', /visa|master\s*card|meeza|(^|[^a-z])card|فيزا|ميزه|بطاقه/, []],
  ['paid', /(^|[^a-z])(cash|paid|tendered)(?![a-z])|المدفوع|نقدي|نقدا|كاش/, ['المدفوع']],
];

function labelOf(line: string): Label | null {
  for (const [l, re] of LABELS) if (re.test(line)) return l;
  const words = line.split(/[^\u0621-\u064a]+/).filter(w => w.length >= 5);
  let best: Label | null = null, least = 3;
  for (const [l, , near] of LABELS) for (const n of near) for (const w of words) {
    const d = distance(w, n);
    if (d <= (n.length > 6 ? 2 : 1) && d < least) { least = d; best = l; } // the closest label wins
  }
  return best;
}

const DATE = /(\d{4})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})(?!\d)|(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4}|\d{2})(?!\d)/;

function findDate(lines: string[], now: Date): Date | null {
  for (const l of lines) {
    const m = l.match(DATE);
    if (!m) continue;
    const [y, mo, d] = m[1] ? [+m[1], +m[2], +m[3]] : [+m[6] < 100 ? 2000 + +m[6] : +m[6], +m[5], +m[4]]; // Egypt writes day first
    const x = new Date(y, mo - 1, d, 12);
    const age = (now.getTime() - x.getTime()) / 864e5;
    // A misread digit can give an impossible, future or very old date: ignore it.
    if (x.getMonth() === mo - 1 && x.getDate() === d && age > -1 && age < 400) return x;
  }
  return null;
}

/** The last money-looking number on a line. Dates, percentages and long codes don't count. */
function lastNumber(line: string): number | null {
  const s = line.replace(DATE, ' ').replace(/\d+(\.\d+)?\s*%|%\s*\d+(\.\d+)?/g, ' ')
    .replace(/(\d)\.(\d{3}),(\d{2})(?!\d)/g, '$1$2.$3').replace(/,(\d{2})(?!\d)/g, '.$1'); // 1.250,75 and 85,50
  const all = [...s.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map(m => ({ raw: m[0], n: Number(m[0].replace(/,/g, '')) }))
    .filter(x => x.raw.replace(/\D/g, '').length <= 8 && x.n > 0 && x.n < 1e6);
  return all.length ? Math.round(all[all.length - 1].n * 100) / 100 : null;
}

const same = (a: number, b: number) => Math.abs(a - b) < 0.02;

function findTotal(lines: string[]): { amount: number | null; sure: boolean } {
  const at: Partial<Record<Label, number>> = {};
  const items: number[] = [];
  let summary = false; // reached the totals part
  lines.forEach((l, i) => {
    const label = labelOf(l), below = lines[i + 1] ?? '';
    if (label && /items|pcs|qty|عدد|قطع/.test(l) && !/\.\d/.test(l)) return; // "Total items 3" is a count, not money
    // Some receipts print the amount under its label.
    const n = lastNumber(l) ?? (label && /^[^\p{L}]*\d[^\p{L}]*(egp|le|جنيه|ج\.?م\.?)?$/u.test(below) ? lastNumber(below) : null);
    if (label === 'sub' || label === 'total') summary = true;
    if (n == null) return;
    if (label) { if (label !== 'total' || at.total == null || n >= at.total) at[label] = n; }
    else if (!summary && !DATE.test(l) && /[.]\d/.test(l)) items.push(n);
  });

  // Other ways to work out the total from the same receipt.
  const proofs: number[] = [];
  if (at.paid != null && at.change != null) proofs.push(at.paid - at.change);
  if (at.sub != null && (at.discount != null || at.tax != null || at.service != null)) proofs.push(at.sub - (at.discount ?? 0) + (at.tax ?? 0) + (at.service ?? 0));
  if (at.card != null) proofs.push(at.card);
  if (items.length > 1) proofs.push(items.reduce((a, b) => a + b, 0));
  const ok = proofs.map(p => Math.round(p * 100) / 100).filter(p => p > 0);

  if (at.total != null && ok.some(p => same(p, at.total!))) return { amount: at.total, sure: true };
  const agreed = ok.find((p, i) => ok.some((q, j) => j > i && same(p, q)));
  if (agreed != null) return { amount: agreed, sure: true };
  if (at.total != null) return { amount: ok.find(p => Math.abs(p - at.total!) < 1) ?? at.total, sure: false }; // 227.0 vs 227.50: a digit got lost
  return { amount: ok[0] ?? at.sub ?? null, sure: false };
}

const SHOPS: [Category, RegExp][] = [
  ['health', /pharmac|صيدلي|ezaby|العزبي|clinic|عياده|hospital|مستشفي|معمل/],
  ['groceries', /market|ماركت|carrefour|كارفور|spinneys|seoudi|سعودي|gourmet|kazyon|كازيون|(^|[^a-z])bim(?![a-z])|خير زمان|kheir zaman|اولاد رجب|ragab|فتح الله|fathalla|grocer|بقاله|خضروات|hyper|هايبر/],
  ['food', /cafe|coffee|restaurant|مطعم|كافيه|قهوه|كشري|مشويات|حلواني|مخبز|bakery|grill|pizza|burger|kfc|mcdonald|starbucks|costa/],
  ['transport', /petrol|fuel|benzin|بنزين|بترول|وطنيه|wataniya|garage|جراج|parking/],
  ['shopping', /b\.?\s?tech|بي تك|zara|h&m|waikiki|ikea|decathlon|defacto|max fashion|raneen|رنين|amazon|jumia|ملابس|احذيه|fashion|store/],
  ['bills', /vodafone|فودافون|orange|etisalat|اتصالات|telecom|كهرباء|electricity|شركه المياه|شركه الغاز/],
  ['education', /bookshop|bookstore|مكتبه|school|مدرسه|university|جامعه/],
  ['fun', /cinema|سينما|(^|[^a-z])gym/],
];

function findCategory(lines: string[]): Category | null {
  const head = lines.slice(0, 5).join(' \n ');
  const shop = SHOPS.find(([, re]) => re.test(head))?.[0];
  if (shop) return shop;
  const votes = new Map<Category, number>();
  for (const l of lines) for (const c of categoriesIn(l)) if (c !== 'salary' && c !== 'bills' && c !== 'family') votes.set(c, (votes.get(c) ?? 0) + 1);
  const [a, b] = [...votes].sort((x, y) => y[1] - x[1]);
  return a && a[1] > (b?.[1] ?? 0) ? a[0] : null;
}

export function parseReceipt(raw: string, now = new Date()): ReceiptData {
  const clean = raw.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const lines = clean.map(norm);
  const all = lines.join('\n');
  const letters = (l: string) => (l.match(/\p{L}/gu) ?? []).length;
  const shop = clean.slice(0, 4).find((l, i) => letters(l) >= 3 && letters(l) > l.length / 2 && !DATE.test(lines[i])) ?? '';
  const method: Method | null = /instapay|انستاباي/.test(all) ? 'instapay' : /vodafone cash|فودافون كاش/.test(all) ? 'wallet'
    : lines.some(l => labelOf(l) === 'card') ? 'card' : lines.some(l => ['paid', 'change'].includes(labelOf(l) ?? '')) ? 'cash' : null;
  return { ...findTotal(lines), date: findDate(lines, now), shop: shop.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}.)]+$/gu, '').slice(0, 40), category: findCategory(lines), method };
}
