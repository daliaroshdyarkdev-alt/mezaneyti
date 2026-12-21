import { useEffect, useState } from 'react';
import type { Settings, Tx } from '../types';
import { missingFields } from './finance';
import { parseLocal } from './parser';

export interface State { settings: Settings; txs: Tx[] }
const KEY = 'mezaneyti:v1';

const defaults = (): State => ({
  settings: {
    lang: navigator.language.startsWith('ar') ? 'ar' : 'en',
    theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
    name: '',
    openingBalance: 0,
    onboarded: false,
  },
  txs: [],
});

function load(): State {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '');
    if (s?.settings && Array.isArray(s.txs)) return s;
  } catch { /* first run */ }
  return defaults();
}

export function useStore() {
  const [state, setState] = useState(load);
  useEffect(() => localStorage.setItem(KEY, JSON.stringify(state)), [state]);
  return [state, setState] as const;
}

export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36);

export function makeTx(text: string, d = parseLocal(text), date = new Date()): Tx {
  return { ...d, id: uid(), text, date: date.toISOString(), incomplete: missingFields(d).length > 0 };
}

const SAMPLES: [number, string][] = [
  [6, 'قبضت 15000'],
  [5, 'سحبت 2000 من ATM'],
  [4, 'دفعت 120 خضار كاش'],
  [3, 'حولت لماما 500 على إنستاباي'],
  [2, 'uber 85 visa'],
  [2, 'استلفت 500 من Ahmed'],
  [1, 'كشري 65 كاش'],
  [0, 'دفعت فاتورة الكهربا'],
];

export const sampleTxs = (now = new Date()): Tx[] =>
  SAMPLES.map(([ago, text], i) =>
    makeTx(text, undefined, new Date(now.getTime() - ago * 864e5 - (SAMPLES.length - i) * 36e5))).reverse();
