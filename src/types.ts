export type Lang = 'ar' | 'en';
export type TxType =
  | 'expense' | 'income' | 'transfer_out' | 'internal'
  | 'borrow' | 'lend' | 'repay_out' | 'repay_in';
export type Method = 'cash' | 'instapay' | 'wallet' | 'card' | 'bank';
export type Category =
  | 'groceries' | 'food' | 'transport' | 'bills' | 'rent' | 'health'
  | 'shopping' | 'fun' | 'education' | 'family' | 'salary' | 'other';
export type Field = 'amount' | 'category' | 'person';

/** What the assistant (local parser or a real AI) extracts from a sentence. */
export interface Draft {
  type: TxType;
  amount: number | null;
  category: Category | null;
  method: Method | null;
  person: string | null;
}

/** A separate budget, e.g. Household or Personal. Built-in ones have an empty name and a translated label. */
export interface Pocket {
  id: string;
  name: string;
  opening: number;
}

export interface Tx extends Draft {
  id: string;
  pocket: string;
  text: string;
  date: string; // ISO
  note?: string;
  incomplete: boolean;
}

export interface Settings {
  lang: Lang;
  theme: 'light' | 'dark';
  name: string;
  pockets: Pocket[];
  onboarded: boolean;
}

export const TYPES: TxType[] = ['expense', 'income', 'transfer_out', 'internal', 'borrow', 'lend', 'repay_out', 'repay_in'];
export const METHODS: Method[] = ['cash', 'instapay', 'wallet', 'card', 'bank'];
export const CATEGORIES: Category[] = ['groceries', 'food', 'transport', 'bills', 'rent', 'health', 'shopping', 'fun', 'education', 'family', 'salary', 'other'];
