import { useEffect, useRef, useState } from 'react';
import type { Settings, Tx } from './types';
import { useStore, makeTx, sampleTxs, savedIds } from './lib/store';
import { prunePhotos, putPhoto } from './lib/photos';
import { parseReceipt } from './lib/receipt';
import { balance, inPocket, missingFields, monthStart, periodTotals } from './lib/finance';
import { mergeAnswer } from './lib/parser';
import { dict, money, savedMsg, show } from './lib/i18n';
import { hooks, native } from './lib/native';
import { readBackup, saveBackup } from './lib/backup';
import { snapshot } from './lib/snapshot';
import { shareContext } from './lib/split';
import { DEFAULT_POCKETS, choosePocket, detectPocket, detectTransfer, guessByDesc, pocketLabel } from './lib/pockets';
import { assistant } from './services/assistant';
import { Icon } from './components/ui';
import { MoveSheet } from './screens/MoveSheet';
import { Onboarding } from './screens/Onboarding';
import { Dashboard } from './screens/Dashboard';
import { History } from './screens/History';
import { ReviewSheet } from './screens/ReviewSheet';
import { Reports } from './screens/Reports';
import { SettingsScreen } from './screens/SettingsScreen';

/** What to do on opening: `?do=voice` or `?do=type` from a browser app shortcut, or the Android widget and shortcuts. */
let start = new URLSearchParams(location.search).get('do');
if (start) history.replaceState(null, '', location.pathname);
const takeStart = () => { const s = start || native?.takeStart() || null; start = null; return s; };

const LAST_WEEK = 'last-week'; // opens Reports on the week that just ended

type Tab = 'home' | 'history' | 'reports' | 'settings';

export default function App() {
  const [state, setState] = useStore();
  const latest = useRef(state);
  latest.current = state;
  const { settings: s, txs } = state;
  const t = s.hide ? { ...dict[s.lang], hide: true } : dict[s.lang]; // `hide` turns amounts on screen into dots
  const [tab, setTab] = useState<Tab>('home');
  const [needs, setNeeds] = useState(false); // open the history on entries that need details
  const [anchor, setAnchor] = useState(''); // part of the next screen to scroll to
  const go = (k: Tab, at = '') => { setTab(k); setAnchor(at); };
  const [pocket, setPocket] = useState('all');
  const [editing, setEditing] = useState<Tx | null>(null);
  const [rest, setRest] = useState<string[]>([]); // entries to finish after the one being edited
  const open = (tx: Tx, after: string[] = []) => { setEditing(tx); setRest(after); };
  const [moving, setMoving] = useState(false);
  const [scan, setScan] = useState<number | null>(null);
  const [draft, setDraft] = useState<{ tx: Tx; photo: Blob; sure: boolean } | null>(null);
  const [toast, setToast] = useState<{ msg: string; undo?: Tx[] } | null>(null);

  useEffect(() => {
    const h = document.documentElement;
    h.lang = s.lang;
    h.dir = s.lang === 'ar' ? 'rtl' : 'ltr';
    h.classList.toggle('dark', s.theme === 'dark');
  }, [s.lang, s.theme]);

  useEffect(() => {
    const el = anchor && document.getElementById(anchor);
    if (el) el.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [tab, anchor]);

  useEffect(() => {
    if (!toast) {
      // Undo is no longer possible, so photos of deleted entries can go (also runs when the app opens).
      const keep = savedIds();
      if (keep) prunePhotos(keep).catch(() => {});
      return;
    }
    const id = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(id);
  }, [toast]);

  // Android app: keep the widget and notifications up to date, and follow the phone's back button and shortcuts.
  const [startTick, setStartTick] = useState(0);
  useEffect(() => {
    if (!native || !s.onboarded) return;
    const send = () => native!.sync(JSON.stringify(snapshot(latest.current)));
    send();
    if (txs.length && !(s.weeklyOff && s.dailyOff) && native.notifications() === 'ask') native.askNotifications();
    document.addEventListener('visibilitychange', send); // a new day may have started
    return () => document.removeEventListener('visibilitychange', send);
  }, [state]);
  useEffect(() => {
    hooks.start = () => { setEditing(null); setDraft(null); setMoving(false); go('home'); setStartTick(n => n + 1); };
    hooks.photo = url => { fetch(url).then(r => r.blob()).then(b => receipt(new File([b], 'photo.jpg', { type: 'image/jpeg' })), () => setToast({ msg: t.receiptBadFile })); };
    hooks.back = () => {
      if (editing) setEditing(null);
      else if (draft) setDraft(null);
      else if (moving) setMoving(false);
      else if (tab !== 'home') go('home');
      else if (sel !== 'all') setPocket('all');
      else return false;
      return true;
    };
  });

  // Pocket scope: 'all' or one pocket id. Everything shown (balance, totals, list, summary) follows it.
  const pockets = s.pockets.map(p => ({ id: p.id, label: pocketLabel(p, t) }));
  const sel = s.pockets.some(p => p.id === pocket) ? pocket : 'all';
  const viewTxs = sel === 'all' ? txs : txs.filter(x => inPocket(x, sel));
  const opening = s.pockets.filter(p => sel === 'all' || p.id === sel).reduce((a, p) => a + (Number(p.opening) || 0), 0);
  const balances: Record<string, number> = { all: balance(txs, s.pockets.reduce((a, p) => a + (Number(p.opening) || 0), 0)) };
  for (const p of s.pockets) balances[p.id] = balance(txs, Number(p.opening) || 0, p.id);
  const cards = s.pockets.map((p, i) => ({ ...pockets[i], balance: balances[p.id], spent: periodTotals(txs.filter(x => inPocket(x, p.id)), monthStart()).spending, limit: p.limit }));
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
    try { navigator.vibrate?.(12); } catch { /* not supported */ }
  };

  /** One entry per part of the sentence, saved together so a single Undo removes them all. */
  const capture = async (parts: string[], amount?: number) => {
    let drafts = await Promise.all(parts.map(p => assistant.extract(p, s.lang)));
    if (amount != null) drafts = drafts.map(d => ({ ...d, amount }));
    const now = new Date();
    const made = shareContext(parts, drafts).map((d, i): Tx => {
      const text = parts[i], move = detectTransfer(text, s.pockets, sel);
      return move
        ? { ...makeTx(text, { ...d, type: 'internal', category: null, person: null }, now, move.from), toPocket: move.to }
        : makeTx(text, d, now, choosePocket(text, d.category, s.pockets, sel));
    });
    const list = made.map(x => `${x.type === 'expense' && x.category ? t.cats[x.category] : t.types[x.type]} ${x.amount == null ? t.none : show(x.amount, t)}`).join(' + ');
    commit([...made, ...latest.current.txs], made.length > 1 ? t.manySaved(made.length, list) : savedText(made[0]));
    return made;
  };

  /** Read a receipt photo, then let the user check it. Nothing is saved until they do. */
  const receipt = async (file: File) => {
    setScan(0);
    try {
      const { readText, shrink } = await import('./lib/ocr');
      let photo: Blob;
      try { photo = await shrink(file); } catch { return setToast({ msg: t.receiptBadFile }); }
      const text = await readText(file, p => setScan(Math.round(p * 100))).catch(() => ''); // unreadable: the user types the total
      const d = parseReceipt(text);
      const ps = latest.current.settings.pockets;
      const pk = sel !== 'all' ? sel : ps.length === 1 ? ps[0].id : guessByDesc(d.shop, d.category, ps) ?? '';
      const label = d.shop ? `${t.receipt} · ${d.shop}` : t.receipt;
      const tx = makeTx(label, { type: 'expense', amount: d.amount, category: d.category, method: d.method, person: null }, d.date ?? new Date(), pk);
      setDraft({ tx: { ...tx, receipt: true }, photo, sure: d.sure });
    } catch {
      setToast({ msg: t.receiptBadFile });
    } finally {
      setScan(null);
    }
  };

  const saveReceipt = async (n: Tx, photo: Blob) => {
    const tx = { ...n, toPocket: n.type === 'internal' && n.toPocket !== n.pocket ? n.toPocket : undefined, incomplete: missingFields(n).length > 0 };
    commit([tx, ...latest.current.txs], savedText(tx));
    setDraft(null);
    try {
      await putPhoto(tx.id, photo);
    } catch {
      commit(latest.current.txs.map(x => (x.id === tx.id ? { ...x, receipt: undefined } : x)), t.receiptNoPhoto);
    }
  };

  /** Adds what the file has and this device doesn't. Nothing already here is changed or removed. */
  const restore = async (file: File) => {
    let b;
    try { b = await readBackup(file); } catch { return setToast({ msg: t.backupBad }); }
    const cur = latest.current, have = new Set(cur.txs.map(x => x.id));
    const added = b.txs.filter(x => !have.has(x.id));
    const settings = cur.txs.length === 0
      ? { ...cur.settings, ...b.settings, onboarded: true }
      : { ...cur.settings, pockets: [...cur.settings.pockets, ...b.settings.pockets.filter(p => !cur.settings.pockets.some(q => q.id === p.id))] };
    latest.current = { settings, txs: [...added, ...cur.txs] };
    setState(latest.current);
    for (const x of added) if (b.photos[x.id]) await putPhoto(x.id, b.photos[x.id]).catch(() => {});
    setToast({ msg: dict[settings.lang].backupDone(added.length) });
  };

  const moveMoney = (from: string, to: string, amount: number) => {
    const text = `${t.transfer(labelOf(from), labelOf(to))}: ${money(amount, dict[s.lang])}`; // saved, so never hidden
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

  /** Go on to the next entry that still needs details, if the user is working through them. */
  const waiting = rest.filter(id => txs.some(x => x.id === id && x.incomplete));
  const openNext = () => {
    const next = latest.current.txs.find(x => x.id === waiting[0]);
    if (next) open(next, waiting.slice(1));
    else setEditing(null);
  };

  const save = (n: Tx) => {
    const toPocket = n.type === 'internal' && n.toPocket !== n.pocket ? n.toPocket : undefined;
    const fixed = { ...n, toPocket, incomplete: missingFields(n).length > 0 };
    commit(latest.current.txs.map(x => (x.id === n.id ? fixed : x)), t.updated);
    openNext();
  };

  const remove = (id: string) => {
    commit(latest.current.txs.filter(x => x.id !== id), t.deleted);
    if (editing) openNext();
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
      <Onboarding onRestore={restore} error={toast?.msg} initialLang={s.lang} onDone={r => setState({
        settings: { ...s, lang: r.lang, name: r.name, pockets: DEFAULT_POCKETS(r.openingBalance, r.lang), onboarded: true },
        txs: r.sample ? sampleTxs() : [],
      })} />
    );
  }

  const nav: [Exclude<Tab, 'history'>, 'home' | 'chart' | 'gear'][] = [['home', 'home'], ['reports', 'chart'], ['settings', 'gear']];

  return (
    <>
      <main className="mx-auto max-w-md px-4 pb-28 pt-[calc(1.5rem+env(safe-area-inset-top))] md:max-w-4xl">
        {tab === 'home' && (
          <Dashboard s={s} t={t} txs={viewTxs} allTxs={txs} set={setSettings}
            onReview={list => open(list[0], list.slice(1).map(x => x.id))} onLastWeek={() => { setPocket('all'); go('reports', LAST_WEEK); }} opening={opening} pockets={cards} sel={sel} onSel={setPocket}
            onOpen={open} onSettings={() => go('settings')} onDelete={remove} onHide={hide => setSettings({ hide })} onPockets={() => go('settings', 'pockets')} onHistory={(n = false) => { setNeeds(n); go('history'); }} onMove={() => setMoving(true)}
            capture={{ startTick, takeStart, find: id => txs.find(x => x.id === id), onReceipt: receipt, scan, onCapture: capture, onAnswer: answer, onPickPocket: pickPocket, onLater: () => setToast({ msg: t.savedLater }), onEdit: tx => open(latest.current.txs.find(x => x.id === tx.id) ?? tx) }} />
        )}
        {tab === 'history' && (
          <History t={t} lang={s.lang} txs={viewTxs} pockets={pockets} sel={sel} startNeeds={needs} onSel={setPocket} onOpen={open} onDelete={remove} onHide={hide => setSettings({ hide })} onBack={() => go('home')} />
        )}
        {tab === 'reports' && (
          <Reports onMessage={msg => setToast({ msg })} startWeek={anchor === LAST_WEEK ? -1 : 0} t={t} lang={s.lang} name={s.name} txs={viewTxs} pockets={pockets} balances={balances} sel={sel} onSel={setPocket} onOpen={open} onHide={hide => setSettings({ hide })} />
        )}
        {tab === 'settings' && (
          <SettingsScreen onBackup={() => void saveBackup(latest.current)} onRestore={restore} s={s} t={t} set={setSettings} onDeletePocket={deletePocket} onDemo={loadDemo} onClear={() => commit([], t.deleted)} />
        )}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto grid h-[calc(3.75rem-1px)] max-w-md grid-cols-3">
          {nav.map(([k, icon]) => {
            const on = tab === k || (k === 'home' && tab === 'history');
            return (
            <button key={k} onClick={() => go(k)} aria-current={on ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 text-xs transition ${on ? 'font-bold text-emerald-700 dark:text-emerald-400' : 'mut font-medium'}`}>
              <Icon name={icon} />
              {t.nav[k]}
            </button>
            );
          })}
        </div>
      </nav>

      {editing && (
        <ReviewSheet key={editing.id} tx={editing} t={t} lang={s.lang} pockets={pockets} left={waiting.length} onSave={save} onDelete={remove} onClose={() => setEditing(null)} />
      )}

      {draft && !editing && !moving && (
        <ReviewSheet key={draft.tx.id} tx={draft.tx} t={t} lang={s.lang} pockets={pockets} scanned={draft} onSave={n => saveReceipt(n, draft.photo)} onDelete={() => {}} onClose={() => setDraft(null)} />
      )}

      {moving && pockets.length > 1 && (
        <MoveSheet t={t} pockets={pockets} balances={balances} from={sel === 'all' ? pockets[0].id : sel} onMove={moveMoney} onClose={() => setMoving(false)} />
      )}

      {toast && !editing && !moving && !draft && (
        <div role="status" className="fixed inset-x-0 top-[calc(0.75rem+env(safe-area-inset-top))] z-50 md:bottom-20 md:top-auto flex justify-center px-4">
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
