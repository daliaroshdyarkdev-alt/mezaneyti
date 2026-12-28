import { useRef, useState, type FormEvent } from 'react';
import type { Lang, Tx } from '../types';
import { missingFields } from '../lib/finance';
import { EXAMPLES, num, question, type T } from '../lib/i18n';
import { splitEntries, type Split } from '../lib/split';
import { Icon } from './ui';

const VKEY = 'mezaneyti:voiceLang';

interface Props {
  t: T;
  lang: Lang;
  target?: string;
  pockets: { id: string; label: string }[];
  onPickPocket: (tx: Tx, pocket: string) => Tx;
  /** Saves one entry per part. `amount` overrides what a single part says. */
  onCapture: (parts: string[], amount?: number) => Promise<Tx[]>;
  /** The entry as it is now, or undefined if it was deleted or undone. */
  find: (id: string) => Tx | undefined;
  onAnswer: (tx: Tx, answer: string) => Promise<Tx>;
  onLater: () => void;
  onEdit: (tx: Tx) => void;
  onReceipt: (file: File) => void;
  scan: number | null; // % read of the receipt being scanned, null when idle
}

export function QuickCapture({ t, target, pockets, onPickPocket, onCapture, find, onAnswer, onLater, onEdit, onReceipt, scan }: Props) {
  const [text, setText] = useState('');
  const [ans, setAns] = useState('');
  // Entries still missing something, asked about one at a time.
  const [queue, setQueue] = useState<string[]>([]);
  const pending = queue.map(find).find(x => x?.incomplete) ?? null;
  const skip = (tx: Tx) => { setAns(''); setHint(''); setQueue(q => q.filter(id => id !== tx.id)); };
  const [many, setMany] = useState<Split | null>(null); // several amounts, not clear how to save them
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [hint, setHint] = useState('');
  const rec = useRef<any>(null);
  // Voice language is separate from the UI language: most users speak Egyptian Arabic even with an English UI.
  const [vLang, setVLang] = useState<Lang>(() => (localStorage.getItem(VKEY) as Lang) || 'ar');
  const toggleVoice = () => {
    const n = vLang === 'ar' ? 'en' : 'ar';
    setVLang(n);
    localStorage.setItem(VKEY, n);
  };

  const store = async (parts: string[], amount?: number) => {
    if (busy) return;
    setBusy(true);
    try {
      const txs = await onCapture(parts, amount);
      setText('');
      setAns('');
      setHint('');
      setMany(null);
      setQueue(txs.filter(x => x.incomplete).map(x => x.id));
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const v = text.trim();
    if (!v || busy) return;
    const sp = splitEntries(v);
    if (sp.sure) await store(sp.parts);
    else setMany(sp); // nothing is saved until the user says how
  };

  const submitAnswer = async (e: FormEvent) => {
    e.preventDefault();
    if (!pending || !ans.trim()) return;
    if (missingFields(pending).includes('amount') && splitEntries(ans).amounts.length > 1) return setHint(t.oneAmount);
    await onAnswer(pending, ans.trim());
    setAns('');
    setHint('');
  };

  const mic = () => {
    if (rec.current) return rec.current.stop(); // second tap stops listening
    const w = window as unknown as Record<string, new () => any>;
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) return setHint(t.micErr.unsupported);
    const r = new SR();
    let failed = false;
    r.lang = vLang === 'ar' ? 'ar-EG' : 'en-US';
    r.interimResults = true;
    r.onresult = (e: any) => { setMany(null); setText(Array.from(e.results as ArrayLike<any>).map(x => x[0].transcript).join('')); };
    r.onerror = (e: any) => {
      failed = e.error !== 'aborted';
      const k = e.error === 'service-not-allowed' ? 'not-allowed' : e.error;
      setHint(t.micErr[k as keyof T['micErr']] ?? t.micErr.unsupported);
    };
    r.onend = () => { rec.current = null; setListening(false); if (!failed) setHint(''); };
    rec.current = r;
    setListening(true);
    setHint(t.listening);
    try { r.start(); } catch { rec.current = null; setListening(false); setHint(t.micErr.unsupported); }
  };

  return (
    <section className="rounded-3xl bg-gradient-to-br from-emerald-600 to-teal-700 p-5 text-white shadow-lg shadow-emerald-900/10">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="text-lg font-semibold">{t.captureTitle}</h2>
        {pockets.length > 1 && <span className="text-xs font-medium text-emerald-100">{target ? t.savingTo(target) : t.autoPocket}</span>}
      </div>
      <form onSubmit={submit} className="mt-3 flex items-center gap-2 rounded-2xl bg-white p-1.5 text-slate-900 dark:bg-slate-900 dark:text-slate-100">
        <input value={text} onChange={e => { setText(e.target.value); setMany(null); }} placeholder={t.capturePh} dir="auto" aria-label={t.captureTitle}
          className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-base outline-none placeholder:text-slate-400" />
        <button type="button" onClick={toggleVoice} title={t.voiceLang} aria-label={`${t.voiceLang}: ${vLang === 'ar' ? 'العربية' : 'English'}`}
          className="h-11 min-w-9 shrink-0 rounded-xl px-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
          {vLang === 'ar' ? 'ع' : 'EN'}
        </button>
        <button type="button" onClick={mic} aria-label="Microphone"
          className={`grid size-11 shrink-0 place-items-center rounded-xl transition ${listening ? 'animate-pulse bg-rose-500 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'}`}>
          <Icon name="mic" />
        </button>
        <button disabled={!text.trim() || busy} aria-label="Save" className="grid size-11 shrink-0 place-items-center rounded-xl bg-emerald-600 text-white transition hover:bg-emerald-700 disabled:opacity-40">
          <Icon name="send" className="size-5 rtl:-scale-x-100" />
        </button>
      </form>
      <label className={`mt-2 flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-white/15 px-4 text-sm font-medium transition focus-within:ring-2 focus-within:ring-white ${scan == null ? 'cursor-pointer hover:bg-white/25' : 'animate-pulse'}`}>
        <Icon name="camera" />
        <span aria-live="polite">{scan == null ? t.receiptAdd : t.receiptReading(scan)}</span>
        <input type="file" accept="image/*" className="sr-only" disabled={scan != null}
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onReceipt(f); }} />
      </label>
      {scan != null && <p className="mt-1.5 text-center text-xs text-emerald-100">{t.receiptFirst}</p>}
      {hint && <p className="mt-2 text-sm text-emerald-50">{hint}</p>}

      {many ? (
        <div role="group" aria-label={t.manyAsk(many.amounts.map(num).join(' + '))} className="mt-3 rounded-2xl bg-white p-4 text-slate-900 dark:bg-slate-900 dark:text-slate-100">
          <p className="font-semibold">{t.manyAsk(many.amounts.map(num).join(' + '))}</p>
          <div className="mt-3 grid grid-cols-1 gap-2">
            <button className="btn-primary" disabled={busy} onClick={() => store(many.parts)}>
              {t.manySplit(many.parts.length)}
              <span className="block text-xs font-normal text-emerald-50">{many.parts.map((p, i) => <span key={i}>{i > 0 && ' · '}<bdi>{p}</bdi></span>)}</span>
            </button>
            {[...new Set([many.amounts.reduce((a, b) => a + b, 0), ...many.amounts])].map((v, i) => (
              <button key={v} disabled={busy} onClick={() => store([text.trim()], Math.round(v * 100) / 100)}
                className="rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200 transition hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-200 dark:ring-emerald-800">
                {(i === 0 ? t.manyTotal : t.manyOnly)(num(v))}
              </button>
            ))}
            <button className="btn-ghost text-sm" onClick={() => setMany(null)}>{t.manyBack}</button>
          </div>
        </div>
      ) : pending ? (
        <div className="mt-3 rounded-2xl bg-white p-4 text-slate-900 dark:bg-slate-900 dark:text-slate-100">
          <p className="truncate text-sm text-slate-500" dir="auto">“{pending.text}”</p>
          <p className="mt-1 font-semibold">{question(missingFields(pending), t, !!pending.toPocket)}</p>
          {pending.pocket === '' && (
            <div className="mt-3 flex flex-wrap gap-2">
              {pockets.filter(p => p.id !== pending.toPocket).map(p => (
                <button key={p.id} onClick={() => onPickPocket(pending, p.id)}
                  className="rounded-full bg-emerald-50 px-4 py-1.5 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200 transition hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-200 dark:ring-emerald-800">
                  {p.label}
                </button>
              ))}
            </div>
          )}
          {missingFields(pending).some(f => f !== 'pocket') && <form onSubmit={submitAnswer} className="mt-3 flex gap-2">
            <input autoFocus value={ans} onChange={e => setAns(e.target.value)} placeholder={t.answerPh} dir="auto" className="inp" />
            <button className="btn-primary shrink-0" disabled={!ans.trim()}>{t.answer}</button>
          </form>}
          <div className="mt-2 flex gap-1 text-sm">
            <button className="btn-ghost px-2 py-1.5" onClick={() => { skip(pending); onLater(); }}>{t.later}</button>
            <button className="btn-ghost px-2 py-1.5" onClick={() => { onEdit(pending); skip(pending); }}>{t.edit}</button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-sm text-emerald-100">{t.tryThese}</span>
          {EXAMPLES.map(x => (
            <button key={x} onClick={() => { setText(x); setMany(null); }} dir="auto" className="rounded-full bg-white/15 px-3 py-1 text-sm transition hover:bg-white/25">{x}</button>
          ))}
        </div>
      )}
    </section>
  );
}
