import { useEffect, useRef, useState } from 'react';
import type { Settings, Tx } from './types';
import { useStore, makeTx, sampleTxs } from './lib/store';
import { balance, inPocket, missingFields } from './lib/finance';
import { mergeAnswer } from './lib/parser';
import { dict, money, savedMsg } from './lib/i18n';
import { DEFAULT_POCKETS, choosePocket, detectPocket, detectTransfer, guessByDesc, pocketLabel } from './lib/pockets';
import { assistant } from './services/assistant';
import { Icon } from './components/ui';
import { MoveSheet } from './screens/MoveSheet';
import { Onboarding } from './screens/Onboarding';
import { Dashboard } from './screens/Dashboard';
import { ReviewSheet } from './screens/ReviewSheet';
import { Reports } from './screens/Reports';
import { SettingsScreen } from './screens/SettingsScreen';

type Tab = 'home' | 'reports' | 'settings';

export default function App() {
  const [state, setState] = useStore();
  const latest = useRef(state);
  latest.current = state;
  const { settings: s, txs } = state;
  const t = dict[s.lang];
  const [tab, setTab] = useState<Tab>('home');
  const [pocket, setPocket] = useState('all');
  const [editing, setEditing] = useState<Tx | null>(null);
  const [moving, setMoving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; undo?: Tx[] } | null>(null);

  useEffect(() => {
    const h = document.documentElement;
    h.lang = s.lang;
    h.dir = s.lang === 'ar' ? 'rtl' : 'ltr';
    h.classList.toggle('dark', s.theme === 'dark');
  }, [s.lang, s.theme]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(id);
  }, [toast]);

  // Pocket scope: 'all' or one pocket id. Everything shown (balance, totals, list, summary) follows it.
  const pockets = s.pockets.map(p => ({ id: p.id, label: pocketLabel(p, t) }));
  const sel = s.pockets.some(p => p.id === pocket) ? pocket : 'all';
  const viewTxs = sel === 'all' ? txs : txs.filter(x => inPocket(x, sel));
  const opening = s.pockets.filter(p => sel === 'all' || p.id === sel).reduce((a, p) => a + (Number(p.opening) || 0), 0);
  const balances: Record<string, number> = { all: balance(txs, s.pockets.reduce((a, p) => a + (Number(p.opening) || 0), 0)) };
  for (const p of s.pockets) balances[p.id] = balance(txs, Number(p.opening) || 0, p.id);
  const labelOf = (id: string) => pockets.find(p => p.id === id)?.label ?? '';
  /** Confirmation text: a transfer names both pockets, anything else names its pocket. */
  const savedText = (tx: Tx) =>
    tx.incomplete || !tx.toPocket ? withPocket(savedMsg(tx, t), tx.pocket) : `${t.moved} ${t.transfer(labelOf(tx.pocket), labelOf(tx.toPocket))}`;
  const withPocket = (msg: string, id: string) => {
    const label = pockets.length > 1 && pockets.find(p => p.id === id)?.label;
    return label ? `${msg} · ${label}` : msg;
  };

  const setSettings = (p: Partial<Settings>) => setState(st => ({ ...st, settings: { ...st.settings, ...p } }));

  /** Every transaction change goes through here so it can be undone. */
  const commit = (next: Tx[], msg: string) => {
    const prev = latest.current.txs;
    latest.current = { ...latest.current, txs: next };
    setState(st => ({ ...st, txs: next }));
    setToast({ msg, undo: prev });
  };

  const capture = async (text: string) => {
    const d = await assistant.extract(text, s.lang);
    const move = detectTransfer(text, s.pockets, sel);
    const tx: Tx = move
      ? { ...makeTx(text, { ...d, type: 'internal', category: null, person: null }, new Date(), move.from), toPocket: move.to }
      : makeTx(text, d, new Date(), choosePocket(text, d.category, s.pockets, sel));
    commit([tx, ...latest.current.txs], savedText(tx));
    return tx;
  };

  const moveMoney = (from: string, to: string, amount: number) => {
    const text = `${t.transfer(labelOf(from), labelOf(to))}: ${money(amount, t)}`;
    const tx: Tx = { ...makeTx(text, { type: 'internal', amount, category: null, method: null, person: null }, new Date(), from), toPocket: to };
    commit([tx, ...latest.current.txs], savedText(tx));
    setMoving(false);
  };

  const answer = async (tx: Tx, ans: string) => {
    let n = mergeAnswer(tx, await assistant.extract(ans, s.lang), ans);
    if (n.pocket === '') {
      // The answer may name the pocket, or the new category may now match a pocket description.
      const options = s.pockets.filter(p => p.id !== n.toPocket);
      const pk = detectPocket(ans, options) ?? (n.toPocket ? null : guessByDesc(`${tx.text} ${ans}`, n.category, options)) ?? '';
      n = { ...n, pocket: pk, incomplete: missingFields({ ...n, pocket: pk }).length > 0 };
    }
    commit(latest.current.txs.map(x => (x.id === tx.id ? n : x)), savedText(n));
    return n;
  };

  const pickPocket = (tx: Tx, pk: string) => {
    const cur = latest.current.txs.find(x => x.id === tx.id) ?? tx;
    const n = { ...cur, pocket: pk, incomplete: missingFields({ ...cur, pocket: pk }).length > 0 };
    commit(latest.current.txs.map(x => (x.id === tx.id ? n : x)), n.toPocket || n.incomplete ? savedText(n) : withPocket(t.updated, pk));
    return n;
  };

  const save = (n: Tx) => {
    const toPocket = n.type === 'internal' && n.toPocket !== n.pocket ? n.toPocket : undefined;
    const fixed = { ...n, toPocket, incomplete: missingFields(n).length > 0 };
    commit(latest.current.txs.map(x => (x.id === n.id ? fixed : x)), t.updated);
    setEditing(null);
  };

  const remove = (id: string) => {
    commit(latest.current.txs.filter(x => x.id !== id), t.deleted);
    setEditing(null);
  };

  const deletePocket = (id: string) => {
    const gone = latest.current.settings.pockets.find(p => p.id === id);
    const [first, ...others] = latest.current.settings.pockets.filter(p => p.id !== id);
    if (!gone || !first) return;
    // Its entries and starting balance move to the first remaining pocket, so the total never changes.
    const swap = (p?: string) => (p === id ? first.id : p);
    setState(st => ({
      settings: { ...st.settings, pockets: [{ ...first, opening: (Number(first.opening) || 0) + (Number(gone.opening) || 0) }, ...others] },
      txs: st.txs.map(x => {
        const pocket = swap(x.pocket)!, toPocket = swap(x.toPocket);
        return { ...x, pocket, toPocket: toPocket === pocket ? undefined : toPocket };
      }),
    }));
  };

  const loadDemo = () => {
    const ps = latest.current.settings.pockets;
    const missing = DEFAULT_POCKETS(0, s.lang).filter(d => !ps.some(p => p.id === d.id));
    if (missing.length) setSettings({ pockets: [...ps, ...missing] });
    commit(sampleTxs(), t.updated);
  };

  if (!s.onboarded) {
    return (
      <Onboarding initialLang={s.lang} onDone={r => setState({
        settings: { ...s, lang: r.lang, name: r.name, pockets: DEFAULT_POCKETS(r.openingBalance, r.lang), onboarded: true },
        txs: r.sample ? sampleTxs() : [],
      })} />
    );
  }

  const nav: [Tab, 'home' | 'chart' | 'gear'][] = [['home', 'home'], ['reports', 'chart'], ['settings', 'gear']];

  return (
    <>
      <main className="mx-auto max-w-md px-4 pb-28 pt-6 md:max-w-4xl">
        {tab === 'home' && (
          <Dashboard s={s} t={t} txs={viewTxs} opening={opening} pockets={pockets} sel={sel} onSel={setPocket}
            onOpen={setEditing} onSettings={() => setTab('settings')} onMove={() => setMoving(true)}
            capture={{ onCapture: capture, onAnswer: answer, onPickPocket: pickPocket, onLater: () => setToast({ msg: t.savedLater }), onEdit: tx => setEditing(latest.current.txs.find(x => x.id === tx.id) ?? tx) }} />
        )}
        {tab === 'reports' && (
          <Reports t={t} lang={s.lang} name={s.name} txs={viewTxs} pockets={pockets} balances={balances} sel={sel} onSel={setPocket} onOpen={setEditing} />
        )}
        {tab === 'settings' && (
          <SettingsScreen s={s} t={t} set={setSettings} onDeletePocket={deletePocket} onDemo={loadDemo} onClear={() => commit([], t.deleted)} />
        )}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto grid max-w-md grid-cols-3">
          {nav.map(([k, icon]) => (
            <button key={k} onClick={() => setTab(k)} aria-current={tab === k ? 'page' : undefined}
              className={`flex flex-col items-center gap-0.5 py-2.5 text-xs font-medium transition ${tab === k ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}`}>
              <Icon name={icon} />
              {t.nav[k]}
            </button>
          ))}
        </div>
      </nav>

      {editing && (
        <ReviewSheet key={editing.id} tx={editing} t={t} pockets={pockets} onSave={save} onDelete={remove} onClose={() => setEditing(null)} />
      )}

      {moving && pockets.length > 1 && (
        <MoveSheet t={t} pockets={pockets} balances={balances} from={sel === 'all' ? pockets[0].id : sel} onMove={moveMoney} onClose={() => setMoving(false)} />
      )}

      {toast && !editing && !moving && (
        <div role="status" className="fixed inset-x-0 bottom-20 z-50 flex justify-center px-4">
          <div className="flex max-w-md items-center gap-3 rounded-2xl bg-slate-900 py-2.5 ps-4 pe-2 text-sm text-white shadow-lg dark:bg-slate-700">
            <span>{toast.msg}</span>
            {toast.undo && (
              <button className="rounded-lg px-3 py-1.5 font-semibold text-emerald-300 hover:bg-white/10"
                onClick={() => { const u = toast.undo!; latest.current = { ...latest.current, txs: u }; setState(st => ({ ...st, txs: u })); setToast(null); }}>
                {t.undo}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
