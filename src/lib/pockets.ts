import type { Category, Lang, Pocket } from '../types';
import { dict, type T } from './i18n';
import { categoriesIn, findPerson, has, norm } from './parser';

export const DEFAULT_POCKETS = (opening = 0, lang: Lang = 'ar'): Pocket[] => [
  { id: 'household', name: '', desc: dict[lang].pocketDescDefault.household, opening },
  { id: 'personal', name: '', desc: dict[lang].pocketDescDefault.personal, opening: 0 },
];

const ALIASES: Record<string, string[]> = {
  household: ['البيت', 'للبيت', 'household', 'home', 'beit', 'el beit'],
  personal: ['شخصي', 'personal', 'shakhsy', 'shakhsi'],
};

export const pocketLabel = (p: Pocket, t: T) =>
  p.name.trim() || (t.pockets as Record<string, string>)[p.id] || t.newPocket;

/** A pocket named in the sentence ("120 خضار للبيت", "netflix personal"). */
export function detectPocket(text: string, pockets: Pocket[]): string | null {
  const s = norm(text);
  for (const p of pockets) {
    const keys = [...(ALIASES[p.id] ?? []), p.name].map(k => norm(k.trim())).filter(k => k.length > 1);
    if (keys.some(k => has(s, k))) return p.id;
  }
  return null;
}

/**
 * Match against each pocket's description: a phrase from it in the sentence, else the same kind of spending.
 * If several fit, the one describing that kind in general wins ("مواصلات" over "بنزين" for an Uber).
 */
export function guessByDesc(text: string, category: Category | null, pockets: Pocket[]): string | null {
  const s = norm(text);
  const only = (ps: Pocket[]) => (ps.length === 1 ? ps[0].id : null); // none or several: ask instead of guessing
  const named = pockets.filter(p => (p.desc ?? '').split(/[,،\n;؛]+/).map(x => norm(x.trim())).some(x => x.length > 2 && has(s, x)));
  if (named.length) return only(named);
  if (!category || category === 'other') return null;
  const same = pockets.filter(p => categoriesIn(p.desc ?? '').includes(category));
  const general = [dict.ar.cats[category], dict.en.cats[category]].map(norm);
  return only(same) ?? only(same.filter(p => general.some(g => has(norm(p.desc), g))));
}

/**
 * Which pocket a new entry goes to: named in the sentence > selected chip > description match.
 * Returns '' when it's still unclear, so the clarification question asks for it.
 */
export function choosePocket(text: string, category: Category | null, pockets: Pocket[], selected: string): string {
  if (pockets.length === 1) return pockets[0].id;
  return detectPocket(text, pockets) ?? (selected !== 'all' ? selected : null) ?? guessByDesc(text, category, pockets) ?? '';
}

// Whole words only: these mark a sentence as moving money.
const MOVE = /(^|\s)(حولت|حول|تحويل|نقلت|نقل|انقل|وديت|بعت)(?=\s|$)|(^|[^a-z0-9])(transfer|move|sent|send|7awel|7awwel|7awal|na2al|ba3at)/;
const FROM = '(?:من|from|men|mn|min)\\s+';
const TO = '(?:(?:الي|to|into|ila|le|li|l)\\s+|لل|ل\\s*)';
const FILLER = '(?:(?:جيب|pocket|the|my|el)\\s+|ال)*'; // "من جيب البيت", "to my personal"
const MORE_ALIASES: Record<string, string[]> = { household: ['house', 'bet'], personal: ['shakhsya'] };

function marked(s: string, prep: string, pockets: Pocket[]) {
  for (const p of pockets) {
    for (const k of [p.name, ...(ALIASES[p.id] ?? []), ...(MORE_ALIASES[p.id] ?? [])]) {
      const key = norm(k.trim()).replace(/^(لل|ال)/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (key.length < 2) continue;
      const m = s.match(new RegExp(`(?:^|\\s)${prep}${FILLER}${key}(?![\\p{L}\\d])`, 'u'));
      if (m) return { id: p.id, phrase: m[0] };
    }
  }
  return null;
}

/**
 * "حولت 500 من البيت لشخصي" / "move 500 to household": money moving between the user's own pockets.
 * With only the target named, the source is the selected chip or, with two pockets, the other one; otherwise '' (ask).
 */
export function detectTransfer(text: string, pockets: Pocket[], selected: string): { from: string; to: string } | null {
  if (pockets.length < 2) return null;
  const s = norm(text);
  const to = marked(s, TO, pockets);
  if (!to) return null;
  const from = marked(s, FROM, pockets);
  if (from) return from.id === to.id ? null : { from: from.id, to: to.id };
  // "حولت لماما 500 للبيت" is money sent to a person, not a transfer.
  if (!MOVE.test(s) || findPerson(s.replace(to.phrase, ' '), false)) return null;
  const others = pockets.filter(p => p.id !== to.id);
  return { from: others.some(p => p.id === selected) ? selected : others.length === 1 ? others[0].id : '', to: to.id };
}
