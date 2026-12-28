// Local, rule-based extraction for Egyptian Arabic, Franco-Arabic and English.
// It stands in for an AI model; see services/assistant.ts for where a real API plugs in.
import type { Category, Draft, Method, Tx, TxType } from '../types';
import { missingFields, NEEDS_PERSON } from './finance';

export const norm = (s: string) =>
  s
    .replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x660))
    .replace(/[\u06f0-\u06f9]/g, d => String(d.charCodeAt(0) - 0x6f0))
    .replace(/[\u064b-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/٫/g, '.').replace(/٬/g, ',')
    .toLowerCase();

// Egyptian Arabic number words (as typed or as speech-to-text returns them), on normalized text.
const UNITS: Record<string, number> = {
  اتنين: 2, اثنين: 2, تلاته: 3, ثلاثه: 3, اربعه: 4, خمسه: 5, سته: 6, سبعه: 7, تمانيه: 8, ثمانيه: 8, تسعه: 9, عشره: 10,
  حداشر: 11, اتناشر: 12, تلتاشر: 13, اربعتاشر: 14, خمستاشر: 15, ستاشر: 16, سبعتاشر: 17, تمنتاشر: 18, تسعتاشر: 19,
  عشرين: 20, تلاتين: 30, ثلاثين: 30, اربعين: 40, خمسين: 50, ستين: 60, سبعين: 70, تمانين: 80, ثمانين: 80, تسعين: 90,
};
const HUNDREDS: Record<string, number> = {
  ميه: 100, مايه: 100, مائه: 100, مئه: 100, ميتين: 200, مئتين: 200, مائتين: 200, تلتميه: 300, ثلاثمائه: 300, ربعميه: 400,
  اربعميه: 400, اربعمائه: 400, خمسميه: 500, خمسمائه: 500, ستميه: 600, ستمائه: 600, سبعميه: 700, سبعمائه: 700,
  تمنميه: 800, ثمانمائه: 800, تسعميه: 900, تسعمائه: 900,
};
const BEFORE_K: Record<string, number> = { تلات: 3, ثلاث: 3, اربع: 4, خمس: 5, ست: 6, سبع: 7, تمن: 8, ثمان: 8, تسع: 9, عشر: 10 };
const THOUSAND = new Set(['الف', 'الاف', 'تلاف']);

const valueOf = (w: string) => UNITS[w] ?? HUNDREDS[w];
const isNumWord = (w: string) => valueOf(w) != null || THOUSAND.has(w) || w === 'الفين' || w in BEFORE_K;

/**
 * "ميه وعشرين" → "120", "خمستاشر الف" → "15000", "الف ونص" → "1500", "بخمسين" → "ب50".
 * Two numbers stay two: "تمانين اوبر وميه اكل" → "80 اوبر و100 اكل".
 * Next to digits only clear cases are converted: in "ازازة ميه 10" the word is water, not 100.
 */
export function wordsToDigits(t: string): string {
  const digits = /\d/.test(t);
  const toks = t.split(' '), out: string[] = [];
  let total = 0, cur = 0, scale = Infinity, unit = false, seen = digits;
  let run: string[] = [], lead = '', fromDigit = false;
  const flush = (next = '') => {
    if (run.length) {
      const n = total + cur;
      const water = run.length === 1 && n === 100 && !/^(جنيه|ج)$/.test(next) && (!next || /^(و|\d)/.test(next));
      if (digits && !fromDigit && (n <= 10 || water)) out.push(...run);
      else { out.push(lead + n); seen = true; }
    }
    total = cur = 0; scale = Infinity; unit = false; run = []; lead = ''; fromDigit = false;
  };
  toks.forEach((tok, i) => {
    const next = toks[i + 1] ?? '';
    const pre = !isNumWord(tok) && /^[وب]/.test(tok) && (isNumWord(tok.slice(1)) || tok === 'ونص') ? tok[0] : '';
    const w = tok.slice(pre.length);
    if (/^\d+$/.test(w) && THOUSAND.has(next)) { flush(tok); run = [tok]; cur = Number(w); scale = 1; fromDigit = true; return; }
    if (w === 'نص' && run.length && scale >= 100 && scale < Infinity) { cur += scale / 2; scale = 1; run.push(tok); return; }
    const v = valueOf(w) ?? (w in BEFORE_K && THOUSAND.has(next) ? BEFORE_K[w] : undefined);
    const thousand = THOUSAND.has(w) ? 1000 : w === 'الفين' ? 2000 : 0;
    if (v == null && !thousand) { flush(tok); out.push(tok); return; }

    // Does it continue the number so far ("ميه" + "وخمسين", "خمسه" + "وعشرين"), or start a new one?
    const continues = run.length > 0 && pre !== 'ب' && (thousand
      ? thousand === 1000 && !pre && cur > 0 && total === 0
      : v! < scale || (unit && v! >= 20 && v! < 100) || (w in BEFORE_K && !total && v! < scale));
    if (!continues) {
      flush(tok);
      // At the start of a number "و" must follow another amount, and next to digits a prefix is required.
      if ((pre === 'و' && !seen) || (digits && !pre)) { out.push(tok); return; }
      lead = pre;
    }
    run.push(tok);
    if (thousand) { total += thousand === 2000 ? 2000 : (cur || 1) * 1000; cur = 0; scale = 1000; unit = false; }
    else { cur += v!; unit = v! < 10; scale = v! >= 100 ? 100 : v! >= 20 ? 10 : 1; }
  });
  flush();
  return out.join(' ');
}

// Latin keywords must start a word ("atm" must not match "fatma"); Arabic ones may carry prefixes (ب، ل، و، ال).
export const has = (t: string, k: string) =>
  /[a-z]/.test(k) ? new RegExp(`(^|[^a-z])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(t) : t.includes(k);
const any = (t: string, ks: string[]) => ks.some(k => has(t, k));
const pick = <T,>(t: string, table: [T, string[]][]) => table.find(([, ks]) => any(t, ks))?.[0] ?? null;

const METHOD_KW: [Method, string[]][] = [
  ['wallet', ['فودافون كاش', 'اتصالات كاش', 'اورانج كاش', 'محفظه', 'vodafone cash', 'vf cash', 'etisalat cash', 'orange cash', 'wallet']],
  ['instapay', ['انستاباي', 'انستا باي', 'انستا', 'instapay', 'insta pay', 'insta', 'ipn']],
  ['card', ['فيزا', 'بالكارت', 'الكارت', 'ماستر', 'كريدت', 'visa', 'card', 'credit', 'debit', 'mastercard']],
  ['bank', ['بنك', 'تحويل بنكي', 'bank']],
  ['cash', ['كاش', 'نقدي', 'نقدا', 'cash', 'kash']],
];

const CAT_KW: [Category, string[]][] = [
  ['salary', ['مرتب', 'راتب', 'قبض', 'salary', 'mortab', 'ratb', '2abadt', 'abadt']],
  ['groceries', ['خضار', 'خضره', 'فاكهه', 'سوبر ماركت', 'سوبرماركت', 'بقاله', 'كارفور', 'لحمه', 'فراخ', 'عيش', 'بيض', 'khodar', '5odar', 'khudar', 'khodaar', 'fakha', 'grocer', 'supermarket', 'carrefour', 'vegetables', 'veggies', 'bread', 'meat', 'chicken']],
  ['food', ['اكل', 'غدا', 'عشا', 'فطار', 'مطعم', 'قهوه', 'كافيه', 'طلبات', 'كشري', 'فول', 'شاورما', 'بيتزا', 'akl', '2akl', 'lunch', 'dinner', 'breakfast', 'restaurant', 'food', 'coffee', 'cafe', 'talabat', 'koshary', 'koshari', 'pizza', 'burger', 'shawerma']],
  ['transport', ['اوبر', 'كريم', 'تاكسي', 'مواصلات', 'بنزين', 'مترو', 'ميكروباص', 'توكتوك', 'uber', 'careem', 'taxi', 'transport', 'mwasalat', 'mowasalat', 'benzin', 'banzeen', 'fuel', 'metro', 'microbus', 'indrive', 'didi', 'swvl']],
  ['rent', ['ايجار', 'rent', 'egar', 'igar']],
  ['bills', ['كهربا', 'مياه', 'غاز', 'انترنت', 'رصيد', 'كارت شحن', 'فاتوره', 'فواتير', 'باقه', 'electricity', 'kahraba', 'water', 'internet', 'wifi', 'bill', 'recharge', 'phone', 'mobile', 'raseed', 'ro2ed']],
  ['health', ['دكتور', 'صيدليه', 'دوا', 'علاج', 'تحاليل', 'doctor', 'pharmacy', 'medicine', 'dawa', 'clinic', 'dentist']],
  ['shopping', ['هدوم', 'لبس', 'جزمه', 'شنطه', 'هديه', 'clothes', 'shopping', 'amazon', 'noon', 'shoes', 'gift', 'hdoom']],
  ['fun', ['سينما', 'خروج', 'نتفليكس', 'شاهد', 'جيم', 'cinema', 'movie', 'netflix', 'spotify', 'shahid', 'outing', 'game', 'gym']],
  ['education', ['كورس', 'دروس', 'درس', 'مدرسه', 'جامعه', 'كتب', 'course', 'lesson', 'school', 'tuition', 'books', 'udemy']],
  ['family', ['ماما', 'بابا', 'اخويا', 'اختي', 'مراتي', 'جوزي', 'mama', 'baba', 'mom', 'dad', 'family', 'akhoya', 'okhti']],
];

/** Every category whose keywords appear in a text (used to read pocket descriptions). */
export const categoriesIn = (text: string) => {
  const t = norm(text);
  return CAT_KW.filter(([, ks]) => any(t, ks)).map(([c]) => c);
};

const KW = {
  repay_in: ['رجعلي', 'رجع لي', 'رجعتلي', 'سددلي', 'paid me back', 'gave me back', 'raga3li', 'rage3li', 'rag3li'],
  repay_out: ['رجعت ل', 'رجعت ال', 'سددت', 'رديت', 'paid back', 'repaid', 'raga3t', 'sadedt'],
  borrow: ['استلفت', 'اتسلفت', 'سلفني', 'اقترضت', 'borrowed', 'borrow', 'estalaft', 'loan from'],
  lend: ['سلفت', 'lent', 'lend', 'sallaft', 'salaft'],
  withdraw: ['سحبت', 'ايداع', 'اودعت', 'حوشت', 'توفير', 'withdrew', 'withdraw', 'atm', 'deposit', 'savings', 'sa7abt'],
  own: ['حسابي', 'محفظتي', 'لنفسي', 'my account', 'own account', 'my wallet', 'myself'],
  income: ['قبضت', 'قبض', 'مرتب', 'راتب', 'استلمت', 'جالي', 'salary', 'got paid', 'received', 'income', 'freelance', 'bonus', '2abadt', 'abadt', 'mortab'],
  send: ['حولت', 'حول', 'بعت', 'ارسلت', 'transfer', 'sent', 'send', '7awelt', 'ba3at'],
};
const RELATIVES = ['ماما', 'بابا', 'mama', 'baba', 'mom', 'dad'];
// Words that are keywords can't be a person's name (relatives can).
const BLOCK_KW = [...Object.values(KW).flat(), ...METHOD_KW.flatMap(x => x[1]), ...CAT_KW.flatMap(x => x[1])].filter(k => !RELATIVES.includes(k));
const STOP = new Set(['على', 'علي', 'عن', 'في', 'من', 'و', 'دفعت', 'جنيه', 'ج', 'on', 'at', 'in', 'via', 'by', 'and', 'the', 'my', 'me', 'egp', 'le', 'pounds', 'paid', 'pay', 'for', 'to', 'from']);

export function findPerson(raw: string, loose: boolean): string | null {
  const ok = (w: string) => w.length > 1 && !STOP.has(norm(w)) && !any(norm(w), BLOCK_KW);
  const res = [
    /(?:^|\s)(?:for|to|from|with|le|li|men|mn)\s+(\p{L}{2,})/giu,
    /(?:^|\s)(?:(?:من|مع)\s+|لـ?\s*)(\p{L}{2,})/gu,
  ];
  for (const re of res) for (const m of raw.matchAll(re)) if (ok(m[1])) return cap(m[1]);
  if (loose) for (const w of raw.split(/\s+/)) if (/^\p{L}+$/u.test(w) && ok(w)) return cap(w);
  return null;
}
const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

export interface Amount { value: number; start: number; end: number; marked: boolean }

const END = '(?![a-z\\u0621-\\u064a])';
const UNIT_AFTER = new RegExp(`^\\s*(kg|kgs|kilo|kilos|kilogram|g|gm|grams?|l|liters?|litres?|ml|pcs|pieces?|tickets?|persons?|people|times|gb|mb|giga|x|كيلو|كيلوهات|جرام|جم|لتر|قطعه|قطع|علبه|علب|كيس|اكياس|ازازه|ازايز|رغيف|تذكره|تذاكر|افراد|اشخاص|مرات|جيجا|ميجا)${END}`);
const TIME_AFTER = new RegExp(`^\\s*(days?|weeks?|months?|years?|hours?|hrs?|minutes?|mins?|am|pm|يوم|ايام|اسبوع|اسابيع|شهر|شهور|سنه|سنين|ساعه|ساعات|دقيقه|دقايق)${END}`);
const LABEL_BEFORE = /(^|[^a-z\u0621-\u064a])(x|no\.?|#|day|month|room|شهر|يوم|رقم|الساعه|شقه|دور|عماره)\s*$/;
const MONEY_AFTER = /^\s*(جنيه|جنيهات|ج|egp|le|l\.e|gneh|pounds?)(?![a-z\u0621-\u064a])/;

/**
 * The numbers that are money, on normalized text. Quantities ("2 كيلو"), dates, percentages and phone numbers don't count.
 * Franco-Arabic writes letters as digits, so a digit inside a word ("dafa3t") or a single digit starting one ("7awelt")
 * is skipped; "5k", "9egp", "w150" and "120khodar" still count.
 * No regex lookbehind here: it breaks the whole app on older iPhones.
 */
export function amountsIn(t: string): Amount[] {
  const blank = (m: string) => ' '.repeat(m.length);
  const s = t.replace(/\b\d{1,4}[/-]\d{1,2}[/-]\d{2,4}\b/g, blank).replace(/\b\d{1,2}[/:]\d{1,2}\b/g, blank);
  const out: Amount[] = [];
  for (const m of s.matchAll(/\d{1,3}(?:,\d{3})+(?!\d)(?:\.\d+)?|\d+(?:\.\d+)?/g)) {
    const before = s.slice(0, m.index), rest = s.slice(m.index + m[0].length);
    const glued = before.match(/[a-z0-9]*$/)![0];
    if (glued && !/^(w|we|wa|b|be|egp|le)$/.test(glued)) continue;
    if (/^\d$/.test(m[0]) && /^[a-z]/.test(rest) && !/^(k|egp|le|gneh|pounds?)(?![a-z])/.test(rest)) continue;
    if (/^\s*%/.test(rest) || /%\s*$/.test(before)) continue;
    if (/^0\d{4,}$/.test(m[0]) || m[0].replace(/\D/g, '').length >= 9) continue;
    const thousand = rest.match(/^\s*(k|alf|الف)(?![a-z\u0600-\u06ff])/);
    const n = parseFloat(m[0].replace(/,/g, ''));
    const value = Math.round(n * (thousand ? 1000 : 1) * 100) / 100;
    const money = MONEY_AFTER.test(rest);
    if (!thousand && !money && (UNIT_AFTER.test(rest) || (n <= 31 && (TIME_AFTER.test(rest) || LABEL_BEFORE.test(before))))) continue;
    if (value <= 0) continue;
    const lead = before.match(/(^|\s)(وب|و|ب|we|wa|w|be|b)\s*$/); // "و150", "ب 80"
    const start = lead ? m.index - lead[0].length + lead[1].length : m.index;
    out.push({ value, start, end: m.index + m[0].length + (thousand?.[0].length ?? 0), marked: !!thousand || money || /(^|\s)(و?ب|be?|for)\s*$/.test(before) });
  }
  // "2 قهوة ب 80": a small bare number before a priced one is a count.
  return out.filter((a, i) => {
    const b = out[i + 1];
    if (!b || a.marked || a.value > 10 || !b.marked) return true;
    const gap = t.slice(a.end, b.start);
    return !/[a-z\u0621-\u064a]/.test(gap) || /[,،+\n]|\s(و|and\s|w\s)/.test(gap);
  });
}

/** Does the text itself say what kind of transaction this is ("حولت", "borrowed", "مرتب")? */
export const hasTypeWord = (t: string) => Object.values(KW).some(ks => any(t, ks));

/** Remove payment method words, so "80 كاش و150 فيزا" shows no item. */
export const stripMethods = (t: string) =>
  METHOD_KW.flatMap(x => x[1]).sort((a, b) => b.length - a.length).reduce((x, k) => x.split(k).join(' '), t);

export function parseLocal(raw: string): Draft {
  const t = wordsToDigits(norm(raw).replace(/\s+/g, ' ').trim());
  const amount = amountsIn(t)[0]?.value ?? null;
  const method = pick(t, METHOD_KW);
  let category = pick(t, CAT_KW);
  const strictPerson = findPerson(raw, false);

  let type: TxType = 'expense';
  if (any(t, KW.repay_in)) type = 'repay_in';
  else if (any(t, KW.repay_out)) type = 'repay_out';
  else if (any(t, KW.borrow)) type = 'borrow';
  else if (any(t, KW.lend)) type = 'lend';
  else if (any(t, KW.withdraw) || (any(t, KW.own) && (any(t, KW.send) || method))) type = 'internal';
  else if (any(t, KW.income)) type = 'income';
  else if (any(t, KW.send)) type = 'transfer_out';
  else if (method && method !== 'cash' && method !== 'card' && strictPerson && (!category || category === 'family')) type = 'transfer_out';

  if (type === 'income') category = category === 'salary' ? 'salary' : 'other';
  else if (type === 'internal' || NEEDS_PERSON.has(type) && type !== 'transfer_out') category = null;
  else if (category === 'salary') category = null;

  const person = NEEDS_PERSON.has(type) ? findPerson(raw, true) : null;
  return { type, amount: amount && amount > 0 ? amount : null, category, method, person };
}

/** Fill only the fields that were missing, from the user's one-line answer. */
export function mergeAnswer(tx: Tx, parsed: Draft, answer: string): Tx {
  const need = missingFields(tx);
  const n: Tx = { ...tx };
  if (need.includes('amount') && parsed.amount) n.amount = parsed.amount;
  if (need.includes('category')) {
    n.category = parsed.category && parsed.category !== 'salary' ? parsed.category : 'other';
    if (!parsed.category) n.note = answer;
  }
  if (need.includes('person')) n.person = parsed.person ?? findPerson(answer, true);
  if (!n.method && parsed.method) n.method = parsed.method;
  n.incomplete = missingFields(n).length > 0;
  return n;
}
