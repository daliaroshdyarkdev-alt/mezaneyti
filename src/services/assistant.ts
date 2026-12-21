// The single place where "AI" lives. Today it is the local rule-based parser.
// To connect a real model, deploy a small backend (keeps API keys off the device) that accepts
// POST { text, lang } and returns a Draft JSON, then set VITE_ASSISTANT_URL in .env.local.
// The AI only *extracts* fields. Balances and totals are always computed in lib/finance.ts.
import type { Draft, Lang } from '../types';
import { CATEGORIES, METHODS, TYPES } from '../types';
import { parseLocal } from '../lib/parser';

export interface AssistantService {
  extract(text: string, lang: Lang): Promise<Draft>;
}

export const localAssistant: AssistantService = {
  extract: async text => parseLocal(text),
};

/** Validate whatever a remote model returns so bad output can never corrupt stored data. */
function sanitize(x: Partial<Draft>, fallback: Draft): Draft {
  const amount = Number(x.amount);
  return {
    type: TYPES.includes(x.type as never) ? x.type! : fallback.type,
    amount: amount > 0 ? Math.round(amount * 100) / 100 : fallback.amount,
    category: CATEGORIES.includes(x.category as never) ? x.category! : fallback.category,
    method: METHODS.includes(x.method as never) ? x.method! : fallback.method,
    person: typeof x.person === 'string' && x.person.trim() ? x.person.trim() : fallback.person,
  };
}

export function remoteAssistant(endpoint: string): AssistantService {
  return {
    async extract(text, lang) {
      const local = parseLocal(text);
      try {
        const r = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, lang }) });
        if (!r.ok) throw new Error(String(r.status));
        return sanitize(await r.json(), local);
      } catch {
        return local; // offline or API down: never block capture
      }
    },
  };
}

const url = import.meta.env.VITE_ASSISTANT_URL as string | undefined;
export const assistant: AssistantService = url ? remoteAssistant(url) : localAssistant;
