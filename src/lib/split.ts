// One sentence, several transactions: "دفعت 80 أوبر و150 أكل" is two entries. Rule-based and deterministic.
// When it isn't clear how the amounts belong together, `sure` is false and the app asks. An amount is never dropped silently.
import type { Draft } from '../types';
import { NEEDS_PERSON } from './finance';
import { amountsIn, categoriesIn, findPerson, hasTypeWord, norm, parseLocal, stripMethods, wordsToDigits } from './parser';

export interface Split {
  parts: string[];
  amounts: number[];
  sure: boolean;
}

const EXPENSE_VERBS = ['دفعت', 'صرفت', 'اشتريت', 'جبت', 'شريت', 'paid', 'pay', 'spent', 'spend', 'bought', 'got', 'dafa3t', 'dafa3', 'saraft', 'sarraft', 'eshtaret', 'eshtareit', 'gebt'];
const TYPE_VERBS = ['حولت', 'بعت', 'ارسلت', 'قبضت', 'استلمت', 'جالي', 'استلفت', 'اتسلفت', 'سلفت', 'سحبت', 'رجعت', 'سددت', 'رديت', 'sent', 'send', 'transfer', 'transferred', 'received', 'borrowed', 'lent', 'withdrew', 'repaid', '7awelt', '2abadt', 'estalaft', 'sallaft', 'salaft', 'sa7abt', 'raga3t', 'ba3at'];
const FILLER = new Set([...EXPENSE_VERBS, ...TYPE_VERBS,
  'جنيه', 'جنيهات', 'ج', 'م', 'egp', 'le', 'gneh', 'pound', 'pounds', 'k', 'الف', 'ب', 'علي', 'عن', 'في', 'من', 'ل', 'و', 'منهم', 'منها', 'كمان', 'بعدين', 'ثم', 'النهارده', 'امبارح', 'يعني',
  'اجمالي', 'الاجمالي', 'المجموع', 'مجموع', 'كله', 'كلهم', 'i', 'a', 'an', 'the', 'my', 'on', 'for', 'in', 'at', 'by', 'of', 'to', 'from', 'and', 'then', 'plus', 'also', 'w', 'we', 'wa', 'b', 'be', '3ala', 'fi', 'men',
  'today', 'yesterday', 'total', 'all', 'altogether', 'is', 'was']);
// Words that tie two numbers to one purchase: change, discounts, alternatives, ranges.
const TIED = /(^|[^a-z\u0621-\u064a])و?(الباقي|باقي|خصم|بدل|او|لحد|لغايه|بقشيش|change|discount|instead|off|or|tip|until|out of|من اصل)(?![a-z\u0621-\u064a])|\d\s*[-–]\s*\d/;
// Where one item ends and the next starts. "و" also counts glued to a word ("واكل").
const CONNECTOR = /[,،;؛+&\n]|\.(?=\s)|(^|\s)(و(?=[\s\d\u0621-\u064a])|(and|then|plus|w|we|wa|ثم|بعدين|كمان)(?=\s|\d))/g;

/** Words that say what the money was for (or who it went to), without verbs, currency and payment methods. */
const content = (s: string) =>
  stripMethods(norm(s)).split(/[^a-z0-9\u0621-\u064a]+/)
    .map(w => (w.startsWith('و') && FILLER.has(w.slice(1)) ? '' : w))
    .filter(w => w && !FILLER.has(w) && !/^و?ب?\d+(k|egp|le|x|جنيه|ج)?$/.test(w));

/** Clean "و150 أكل" to "150 أكل", but leave real words that start with و alone. */
function tidy(s: string) {
  let x = s.trim().replace(/^[\s,،;؛+&.:]+|[\s,،;؛+&:]+$/g, '');
  x = x.replace(/^(و(?=[\s\d\u0660-\u0669\u06f0-\u06f9])|(and|then|plus|w|we|wa|ثم|وبعدين|بعدين|وكمان|كمان)(?=[\s\d\u0660-\u0669\u06f0-\u06f9]))\s*/i, '').replace(/[\s,،]+(و|and|w)$/i, '');
  const rest = x.slice(1);
  if (x.startsWith('و')) {
    const word = norm(rest.split(/\s+/)[0]), full = norm(x.split(/\s+/)[0]);
    if (FILLER.has(word) || (categoriesIn(word).length && !categoriesIn(full).some(c => !categoriesIn(word).includes(c)))) x = rest;
  }
  return x.trim();
}

export function splitEntries(raw: string): Split {
  const one = (sure = true, amounts: number[] = []): Split => ({ parts: [raw.trim()], amounts, sure });
  // Same length as its normalized form, so positions match and the user's own spelling is kept.
  const base = raw.replace(/[\u064b-\u0652\u0640]/g, '').replace(/[^\S\n]+/g, ' ').trim();
  const flat = norm(base), s = wordsToDigits(flat);
  const shown = s === flat && base.length === s.length ? base : s;

  const found = amountsIn(s);
  if (found.length < 2) return one(true, found.map(a => a.value));

  let sure = !TIED.test(s) && found.every(a => a.marked || a.value > 10); // "2 coffee and 3 tea" are probably counts
  const cuts: number[] = [], joined: boolean[] = [];
  let start = 0;
  for (let i = 0; i + 1 < found.length; i++) {
    const a = found[i], b = found[i + 1];
    const between = s.slice(a.end, b.start);
    const cs = [...between.matchAll(CONNECTOR)].map(m => a.end + m.index);
    if (/^(و|w|we|wa)/.test(s.slice(b.start, b.start + 3))) cs.push(b.start); // "و150"
    const itemFirst = content(s.slice(start, a.start)).length > 0; // "uber 80" or "80 uber"
    let cut: number;
    if (cs.length) cut = itemFirst ? cs[0] : cs[cs.length - 1];
    else cut = itemFirst ? a.end : b.start;
    cuts.push(cut); joined.push(cs.length > 0);
    start = cut;
  }
  const edges = [0, ...cuts, s.length];
  let list = found.map((a, i) => ({ amount: a.value, text: s.slice(edges[i], edges[i + 1]), show: tidy(shown.slice(edges[i], edges[i + 1])) }));

  // "230: 80 uber and 150 food", or "... total 230": the sum of the others is not another expense.
  if (list.length > 2) {
    const sum = list.reduce((x, p) => x + p.amount, 0);
    const recap = list.findIndex((p, i) => (i === 0 || i === list.length - 1) && !content(p.text).length && Math.abs(sum - 2 * p.amount) < 0.005);
    if (recap >= 0) { list = list.filter((_, i) => i !== recap); joined.splice(Math.min(recap, joined.length - 1), 1); }
  }

  const known = (t: string) => categoriesIn(t).length > 0 || parseLocal(t).type !== 'expense';
  sure &&= list.every(p => content(p.text).length > 0 || parseLocal(p.text).type !== 'expense');
  sure &&= joined.every((j, i) => j || (known(list[i].text) && known(list[i + 1].text)));
  return { parts: list.map(p => p.show), amounts: list.map(p => p.amount), sure };
}

/** Let a later part reuse what the sentence said once: "حولت 500 لماما و300 لبابا", "80 أوبر و150 أكل فيزا". */
export function shareContext(parts: string[], drafts: Draft[]): Draft[] {
  const out: Draft[] = [];
  drafts.forEach((d, i) => {
    const prev = out[i - 1], t = norm(parts[i]), words = t.split(/[^a-z0-9\u0621-\u064a]+/);
    const verb = hasTypeWord(t) || words.some(w => [w, w.replace(/^و/, '')].some(x => EXPENSE_VERBS.includes(x) || TYPE_VERBS.includes(x)));
    if (prev && prev.type !== 'expense' && !verb && (d.type === 'expense' || d.type === 'transfer_out') && (!d.category || d.category === 'family')) {
      d = { ...d, type: prev.type,
        category: prev.type === 'income' ? 'other' : prev.type === 'transfer_out' ? d.category : null,
        person: NEEDS_PERSON.has(prev.type) ? findPerson(parts[i], true) : null };
    }
    out.push(d);
  });
  const last = out[out.length - 1];
  return out.map(d => (!d.method && last.method && d.type === last.type ? { ...d, method: last.method } : d));
}
