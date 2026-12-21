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

// Latin keywords must start a word ("atm" must not match "fatma"); Arabic ones may carry prefixes (ب، ل، و، ال).
const has = (t: string, k: string) => (/[a-z]/.test(k) ? new RegExp(`(^|[^a-z])${k}`).test(t) : t.includes(k));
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
  ['transport', ['اوبر', 'كريم', 'تاكسي', 'مواصلات', 'بنزين', 'مترو', 'ميكروباص', 'توكتوك', 'uber', 'careem', 'taxi', 'mwasalat', 'mowasalat', 'benzin', 'banzeen', 'fuel', 'metro', 'microbus', 'indrive', 'didi', 'swvl']],
  ['rent', ['ايجار', 'rent', 'egar', 'igar']],
  ['bills', ['كهربا', 'مياه', 'غاز', 'انترنت', 'رصيد', 'كارت شحن', 'فاتوره', 'باقه', 'electricity', 'kahraba', 'water', 'internet', 'wifi', 'bill', 'recharge', 'phone', 'mobile', 'raseed', 'ro2ed']],
  ['health', ['دكتور', 'صيدليه', 'دوا', 'علاج', 'تحاليل', 'doctor', 'pharmacy', 'medicine', 'dawa', 'clinic', 'dentist']],
  ['shopping', ['هدوم', 'لبس', 'جزمه', 'شنطه', 'هديه', 'clothes', 'shopping', 'amazon', 'noon', 'shoes', 'gift', 'hdoom']],
  ['fun', ['سينما', 'خروجه', 'نتفليكس', 'شاهد', 'جيم', 'cinema', 'movie', 'netflix', 'spotify', 'shahid', 'outing', 'game', 'gym']],
  ['education', ['كورس', 'دروس', 'درس', 'مدرسه', 'جامعه', 'كتب', 'course', 'lesson', 'school', 'tuition', 'books', 'udemy']],
  ['family', ['ماما', 'بابا', 'اخويا', 'اختي', 'مراتي', 'جوزي', 'mama', 'baba', 'mom', 'dad', 'family', 'akhoya', 'okhti']],
];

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

function findPerson(raw: string, loose: boolean): string | null {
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

export function parseLocal(raw: string): Draft {
  const t = norm(raw);
  const m = t.match(/(\d[\d,]*(?:\.\d+)?)(?:\s*(k|alf|الف)(?![a-z\u0600-\u06ff]))?/);
  const amount = m ? parseFloat(m[1].replace(/,/g, '')) * (m[2] ? 1000 : 1) : null;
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
