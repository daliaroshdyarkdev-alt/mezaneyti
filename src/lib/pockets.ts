import type { Category, Lang, Pocket } from '../types';
import { dict, type T } from './i18n';
import { categoriesIn, has, norm } from './parser';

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

/** Match against each pocket's description: a phrase from it in the sentence, or the same kind of spending. */
export function guessByDesc(text: string, category: Category | null, pockets: Pocket[]): string | null {
  const s = norm(text);
  const hits = pockets.filter(p => {
    const phrases = (p.desc ?? '').split(/[,،\n;؛]+/).map(x => norm(x.trim())).filter(x => x.length > 2);
    return phrases.some(ph => has(s, ph)) || (!!category && category !== 'other' && categoriesIn(p.desc ?? '').includes(category));
  });
  return hits.length === 1 ? hits[0].id : null; // none or several: ask instead of guessing
}

/**
 * Which pocket a new entry goes to: named in the sentence > selected chip > description match.
 * Returns '' when it's still unclear, so the clarification question asks for it.
 */
export function choosePocket(text: string, category: Category | null, pockets: Pocket[], selected: string): string {
  if (pockets.length === 1) return pockets[0].id;
  return detectPocket(text, pockets) ?? (selected !== 'all' ? selected : null) ?? guessByDesc(text, category, pockets) ?? '';
}
