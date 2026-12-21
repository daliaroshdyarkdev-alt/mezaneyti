import type { Pocket } from '../types';
import type { T } from './i18n';
import { has, norm } from './parser';

export const DEFAULT_POCKETS = (opening = 0): Pocket[] => [
  { id: 'household', name: '', opening },
  { id: 'personal', name: '', opening: 0 },
];

const ALIASES: Record<string, string[]> = {
  household: ['البيت', 'للبيت', 'household', 'home', 'beit', 'el beit'],
  personal: ['شخصي', 'personal', 'shakhsy', 'shakhsi'],
};

export const pocketLabel = (p: Pocket, t: T) =>
  p.name.trim() || (t.pockets as Record<string, string>)[p.id] || t.newPocket;

/** A pocket named in the sentence ("120 خضار للبيت", "netflix personal") wins over the selected one. */
export function detectPocket(text: string, pockets: Pocket[]): string | null {
  const s = norm(text);
  for (const p of pockets) {
    const keys = [...(ALIASES[p.id] ?? []), p.name].map(k => norm(k.trim())).filter(k => k.length > 1);
    if (keys.some(k => has(s, k))) return p.id;
  }
  return null;
}
