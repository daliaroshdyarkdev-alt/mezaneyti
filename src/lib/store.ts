import { useEffect, useState } from 'react';
import type { Pocket, Settings, Tx } from '../types';
import { missingFields } from './finance';
import { parseLocal } from './parser';
import { DEFAULT_POCKETS } from './pockets';

export interface State { settings: Settings; txs: Tx[] }
const KEY = 'mezaneyti:v1';

const defaults = (): State => ({
  settings: {
    lang: navigator.language.startsWith('ar') ? 'ar' : 'en',
    theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
    name: '',
    pockets: DEFAULT_POCKETS(),
    onboarded: false,
  },
  txs: [],
});

function load(): State {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '');
    if (s?.settings && Array.isArray(s.txs)) {
      // Data saved before pockets existed: old opening balance goes to the first pocket.
      if (!s.settings.pockets?.length) s.settings.pockets = DEFAULT_POCKETS(s.settings.openingBalance ?? 0, s.settings.lang);
      delete s.settings.openingBalance;
      // Pockets saved before descriptions existed get the default description.
      const defs = DEFAULT_POCKETS(0, s.settings.lang);
      s.settings.pockets = s.settings.pockets.map((p: Pocket) =>
        typeof p.desc === 'string' ? p : { ...p, desc: defs.find(d => d.id === p.id)?.desc ?? '' });
      const first = s.settings.pockets[0].id;
      s.txs = s.txs.map((t: Tx) => (typeof t.pocket === 'string' ? t : { ...t, pocket: first })); // '' = undecided, keep it
      return s;
    }
  } catch { /* first run */ }
  return defaults();
}

export function useStore() {
  const [state, setState] = useState(load);
  useEffect(() => localStorage.setItem(KEY, JSON.stringify(state)), [state]);
  return [state, setState] as const;
}

/** Ids of the transactions saved on this device right now. */
export function savedIds(): Set<string> | null {
  try { return new Set((JSON.parse(localStorage.getItem(KEY)!) as State).txs.map(x => x.id)); } catch { return null; }
}

export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36);

export function makeTx(text: string, d = parseLocal(text), date = new Date(), pocket = 'household'): Tx {
  return { ...d, id: uid(), pocket, text, date: date.toISOString(), incomplete: missingFields({ ...d, pocket }).length > 0 };
}

const SAMPLES: [number, string, string][] = [
  [6, 'قبضت 15000', 'personal'],
  [5, 'سحبت 2000 من ATM', 'personal'],
  [4, 'دفعت 120 خضار كاش', 'household'],
  [3, 'حولت لماما 500 على إنستاباي', 'personal'],
  [2, 'uber 85 visa', 'personal'],
  [2, 'استلفت 500 من Ahmed', 'personal'],
  [1, 'كشري 65 كاش', 'personal'],
  [0, 'دفعت فاتورة الكهربا', 'household'],
];

export const sampleTxs = (now = new Date()): Tx[] =>
  SAMPLES.map(([ago, text, pocket], i) =>
    makeTx(text, undefined, new Date(now.getTime() - ago * 864e5 - (SAMPLES.length - i) * 36e5), pocket)).reverse();
