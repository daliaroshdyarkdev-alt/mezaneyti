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

/** "ميه وعشرين" → "120", "خمستاشر الف" → "15000", "الف ونص" → "1500", "تلات الاف" → "3000". */
export function wordsToDigits(t: string): string {
  if (/\d/.test(t)) return t; // digits win: "ازازة ميه 10" is water for 10, not 100
  const toks = t.split(/\s+/), out: string[] = [];
  let total = 0, cur = 0, last = 1, run = false;
  const flush = () => { if (run) out.push(String(total + cur)); total = cur = 0; last = 1; run = false; };
  toks.forEach((tok, i) => {
    const w = run && tok.length > 1 && tok.startsWith('و') ? tok.slice(1) : tok; // "وعشرين" → "عشرين"
    const next = toks[i + 1] ?? '';
    if (/^\d+$/.test(w) && THOUSAND.has(next)) { flush(); cur = Number(w); run = true; }
    else if (w in UNITS) { cur += UNITS[w]; run = true; last = 1; }
    else if (w in HUNDREDS) { cur += HUNDREDS[w]; run = true; last = 100; }
    else if (w in BEFORE_K && THOUSAND.has(next)) { cur += BEFORE_K[w]; run = true; }
    else if (THOUSAND.has(w)) { total += (cur || 1) * 1000; cur = 0; run = true; last = 1000; }
    else if (w === 'الفين') { total += 2000; run = true; last = 1000; }
    else if (w === 'نص' && run && last > 1) { cur += last / 2; }
    else { flush(); out.push(tok); }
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
  ['bills', ['كهربا', 'مياه', 'غاز', 'انترنت', 'رصيد', 'كارت شحن', 'فاتوره', 'باقه', 'electricity', 'kahraba', 'water', 'internet', 'wifi', 'bill', 'recharge', 'phone', 'mobile', 'raseed', 'ro2ed']],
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

/**
 * First number that is really an amount. Franco-Arabic writes letters as digits, so a digit inside a word
 * ("dafa3t") or a single digit starting one ("7awelt", "5odar") is skipped; "5k", "9egp" and "120khodar" still count.
 * No regex lookbehind here: it breaks the whole app on older iPhones.
 */
function findAmount(t: string): number | null {
  for (const m of t.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    const rest = t.slice(m.index + m[0].length);
    if (/[a-z]/.test(t.charAt(m.index - 1))) continue;
    if (m[0].length === 1 && /^[a-z]/.test(rest) && !/^(k|egp|le|gneh|pounds?)(?![a-z])/.test(rest)) continue;
    const thousand = /^\s*(k|alf|الف)(?![a-z\u0600-\u06ff])/.test(rest);
    return parseFloat(m[0].replace(/,/g, '')) * (thousand ? 1000 : 1);
  }
  return null;
}

export function parseLocal(raw: string): Draft {
  const t = wordsToDigits(norm(raw));
  const amount = findAmount(t);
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
