import { useEffect, useRef, useState } from 'react';
import type { Settings, Tx } from './types';
import { useStore, makeTx, sampleTxs } from './lib/store';
import { missingFields } from './lib/finance';
import { mergeAnswer } from './lib/parser';
import { dict, savedMsg } from './lib/i18n';
import { assistant } from './services/assistant';
import { Icon } from './components/ui';
import { Onboarding } from './screens/Onboarding';
import { Dashboard } from './screens/Dashboard';
import { ReviewSheet } from './screens/ReviewSheet';
import { Summary } from './screens/Summary';
import { SettingsScreen } from './screens/SettingsScreen';

type Tab = 'home' | 'summary' | 'settings';

export default function App() {
  const [state, setState] = useStore();
  const latest = useRef(state);
  latest.current = state;
  const { settings: s, txs } = state;
  const t = dict[s.lang];
  const [tab, setTab] = useState<Tab>('home');
  const [editing, setEditing] = useState<Tx | null>(null);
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

  const setSettings = (p: Partial<Settings>) => setState(st => ({ ...st, settings: { ...st.settings, ...p } }));

  /** Every data change goes through here so it can be undone. */
  const commit = (next: Tx[], msg: string) => {
    const prev = latest.current.txs;
    latest.current = { ...latest.current, txs: next };
    setState(st => ({ ...st, txs: next }));
    setToast({ msg, undo: prev });
  };

  const capture = async (text: string) => {
    const tx = makeTx(text, await assistant.extract(text, s.lang));
    commit([tx, ...latest.current.txs], savedMsg(tx, t));
    return tx;
  };

  const answer = async (tx: Tx, ans: string) => {
    const n = mergeAnswer(tx, await assistant.extract(ans, s.lang), ans);
    commit(latest.current.txs.map(x => (x.id === tx.id ? n : x)), n.incomplete ? t.savedPartial : savedMsg(n, t));
    return n;
  };

  const save = (n: Tx) => {
    const fixed = { ...n, incomplete: missingFields(n).length > 0 };
    commit(latest.current.txs.map(x => (x.id === n.id ? fixed : x)), t.updated);
    setEditing(null);
  };

  const remove = (id: string) => {
    commit(latest.current.txs.filter(x => x.id !== id), t.deleted);
    setEditing(null);
  };

  if (!s.onboarded) {
    return (
      <Onboarding initialLang={s.lang} onDone={r => setState({
        settings: { ...s, lang: r.lang, name: r.name, openingBalance: r.openingBalance, onboarded: true },
        txs: r.sample ? sampleTxs() : [],
      })} />
    );
  }

  const nav: [Tab, 'home' | 'chart' | 'gear'][] = [['home', 'home'], ['summary', 'chart'], ['settings', 'gear']];

  return (
    <>
      <main className="mx-auto max-w-md px-4 pb-28 pt-6 md:max-w-4xl">
        {tab === 'home' && (
          <Dashboard s={s} t={t} txs={txs} onOpen={setEditing}
            capture={{ onCapture: capture, onAnswer: answer, onLater: () => setToast({ msg: t.savedLater }), onEdit: tx => setEditing(latest.current.txs.find(x => x.id === tx.id) ?? tx) }} />
        )}
        {tab === 'summary' && <Summary t={t} lang={s.lang} txs={txs} />}
        {tab === 'settings' && (
          <SettingsScreen s={s} t={t} set={setSettings} onDemo={() => commit(sampleTxs(), t.updated)} onClear={() => commit([], t.deleted)} />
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

      {editing && <ReviewSheet key={editing.id} tx={editing} t={t} onSave={save} onDelete={remove} onClose={() => setEditing(null)} />}

      {toast && (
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
