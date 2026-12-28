export type Lang = 'ar' | 'en';
export type TxType =
  | 'expense' | 'income' | 'transfer_out' | 'internal'
  | 'borrow' | 'lend' | 'repay_out' | 'repay_in';
export type Method = 'cash' | 'instapay' | 'wallet' | 'card' | 'bank';
export type Category =
  | 'groceries' | 'food' | 'transport' | 'bills' | 'rent' | 'health'
  | 'shopping' | 'fun' | 'education' | 'family' | 'salary' | 'other';
export type Field = 'amount' | 'category' | 'person' | 'pocket';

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
  /** Short description ("groceries, bills, rent") used to route entries to this pocket. */
  desc: string;
  opening: number;
  /** Monthly spending limit; no limit when missing. */
  limit?: number;
}

export interface Tx extends Draft {
  id: string;
  pocket: string; // '' = not decided yet (asked in the clarification)
  toPocket?: string; // set on 'internal' entries that move money from `pocket` to another pocket
  text: string;
  date: string; // ISO
  note?: string;
  receipt?: boolean; // has a photo in lib/photos.ts
  incomplete: boolean;
}

export interface Settings {
  lang: Lang;
  theme: 'light' | 'dark';
  name: string;
  hide?: boolean; // amounts hidden on screen
  // Reminder cards on Home are on unless switched off. "Seen" keeps the last one dismissed.
  widgetAmounts?: boolean; // Android widget shows amounts (off: anyone holding the phone can see it)
  weeklyOff?: boolean;
  dailyOff?: boolean;
  weekSeen?: string; // first day (YYYY-MM-DD) of the summarised week
  reviewSeen?: string; // day (YYYY-MM-DD)
  pockets: Pocket[];
  onboarded: boolean;
}

export const TYPES: TxType[] = ['expense', 'income', 'transfer_out', 'internal', 'borrow', 'lend', 'repay_out', 'repay_in'];
export const METHODS: Method[] = ['cash', 'instapay', 'wallet', 'card', 'bank'];
export const CATEGORIES: Category[] = ['groceries', 'food', 'transport', 'bills', 'rent', 'health', 'shopping', 'fun', 'education', 'family', 'salary', 'other'];
