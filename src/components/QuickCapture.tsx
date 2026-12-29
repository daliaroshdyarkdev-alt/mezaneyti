import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Lang, Tx } from '../types';
import { missingFields } from '../lib/finance';
import { EXAMPLES, num, question, type T } from '../lib/i18n';
import { installed } from '../lib/ios';
import { native } from '../lib/native';
import { splitEntries, type Split } from '../lib/split';
import { Icon } from './ui';

const VKEY = 'mezaneyti:voiceLang';

interface Props {
  t: T;
  target?: string; // label of the pocket being viewed
  examples: boolean; // show example sentences (new users)
  pockets: { id: string; label: string }[];
  onPickPocket: (tx: Tx, pocket: string) => Tx;
  /** Saves one entry per part. `amount` overrides what a single part says. */
  onCapture: (parts: string[], amount?: number) => Promise<Tx[]>;
  /** The entry as it is now, or undefined if it was deleted or undone. */
  find: (id: string) => Tx | undefined;
  onAnswer: (tx: Tx, answer: string) => Promise<Tx>;
  onLater: () => void;
  onEdit: (tx: Tx) => void;
  /** What a home-screen shortcut or widget asked for, once: start listening or typing. */
  startTick: number; // changes when there is something new to take
  takeStart: () => string | null;
  onReceipt: (file: File) => void;
  scan: number | null; // % read of the receipt being scanned, null when idle
}

export function QuickCapture({ t, target, examples, pockets, onPickPocket, onCapture, find, onAnswer, onLater, onEdit, startTick, takeStart, onReceipt, scan }: Props) {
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
  const input = useRef<HTMLInputElement>(null);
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
    // Speech recognition is unreliable in installed iPhone web apps; the keyboard's own microphone always works.
    if (installed) { input.current?.focus(); return setHint(t.keyboardMic); }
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

  useEffect(() => {
    const start = takeStart();
    if (start === 'voice') mic();
    if (start === 'type') { input.current?.focus(); native?.keyboard(); }
    if (start === 'receipt') native?.pickPhoto();
  }, [startTick]);

  const typed = !!text.trim();

  // On phones this is docked above the tab bar, within thumb reach; on wide screens it is a normal card.
  return (
    <section className="fixed inset-x-0 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-30 rounded-t-2xl border-t border-slate-200 bg-white px-4 pb-3 pt-2 shadow-[0_-6px_20px_rgb(15_23_42/0.12)] dark:border-slate-700 dark:bg-slate-900 md:static md:rounded-2xl md:border md:py-4 md:shadow-sm">
      <div className="mx-auto max-w-md md:max-w-none">
      {many ? (
        <div role="group" aria-label={t.manyAsk(many.amounts.map(num).join(' + '))} className="mb-3 max-h-[55dvh] overflow-y-auto rounded-2xl bg-slate-100 p-4 dark:bg-slate-800">
          <p className="font-semibold">{t.manyAsk(many.amounts.map(num).join(' + '))}</p>
          <div className="mt-3 grid grid-cols-1 gap-2">
            <button className="btn-primary" disabled={busy} onClick={() => store(many.parts)}>
              {t.manySplit(many.parts.length)}
              <span className="block text-xs font-normal text-emerald-50">{many.parts.map((p, i) => <span key={i}>{i > 0 && ' · '}<bdi>{p}</bdi></span>)}</span>
            </button>
            {[...new Set([many.amounts.reduce((a, b) => a + b, 0), ...many.amounts])].map((v, i) => (
              <button key={v} disabled={busy} onClick={() => store([text.trim()], Math.round(v * 100) / 100)}
                className="rounded-xl bg-white px-4 py-2.5 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200 transition hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-200 dark:ring-emerald-800">
                {(i === 0 ? t.manyTotal : t.manyOnly)(num(v))}
              </button>
            ))}
            <button className="btn-ghost text-sm" onClick={() => setMany(null)}>{t.manyBack}</button>
          </div>
        </div>
      ) : pending ? (
        <div className="mb-3 max-h-[55dvh] overflow-y-auto rounded-2xl bg-slate-100 p-4 dark:bg-slate-800">
          <p className="truncate text-sm mut" dir="auto">“{pending.text}”</p>
          <p className="mt-1 font-semibold">{question(missingFields(pending), t, !!pending.toPocket)}</p>
          {pending.pocket === '' && (
            <div className="mt-3 flex flex-wrap gap-2">
              {pockets.filter(p => p.id !== pending.toPocket).map(p => (
                <button key={p.id} onClick={() => onPickPocket(pending, p.id)}
                  className="rounded-full bg-white px-4 py-2 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200 transition hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-200 dark:ring-emerald-800">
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
      ) : null}
        <div className="flex min-h-9 items-center justify-between gap-2">
          <label htmlFor="capture" className="min-w-0 truncate text-sm font-semibold">{t.captureTitle}</label>
          {target && <span className="min-w-0 flex-1 truncate text-end text-xs font-medium text-emerald-700 dark:text-emerald-400">{t.savingTo(target)}</span>}
          <button type="button" onClick={toggleVoice} title={t.voiceLang} aria-label={`${t.voiceLang}: ${vLang === 'ar' ? 'العربية' : 'English'}`}
            className="mut -me-2 flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium transition hover:bg-slate-100 dark:hover:bg-slate-800">
            <Icon name="mic" className="size-4" />{vLang === 'ar' ? 'عربي' : 'English'}
          </button>
        </div>
        <form onSubmit={submit} className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Icon name="pen" className="mut pointer-events-none absolute start-3 top-3.5 size-5" />
            <input id="capture" ref={input} value={text} onChange={e => { setText(e.target.value); setMany(null); }} placeholder={t.capturePh} dir={text ? 'auto' : undefined} autoComplete="off" enterKeyHint="send"
              className="ph h-12 w-full rounded-xl border-2 border-emerald-700 bg-white pe-3 ps-10 text-base outline-none transition focus:ring-4 focus:ring-emerald-600/25 dark:border-emerald-400 dark:bg-slate-950" />
          </div>
          <label title={t.receiptAdd} className={`mut grid size-12 shrink-0 place-items-center rounded-xl bg-slate-100 transition focus-within:ring-2 focus-within:ring-emerald-600 dark:bg-slate-800 ${scan == null ? 'cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700' : 'animate-pulse'}`}>
            <Icon name="camera" />
            <span className="sr-only">{scan == null ? t.receiptAdd : t.receiptReading(scan)}</span>
            <input type="file" accept="image/*" className="sr-only" disabled={scan != null}
              onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onReceipt(f); }} />
          </label>
          {typed && !listening ? (
            <button disabled={busy} aria-label="Save" className="grid size-12 shrink-0 place-items-center rounded-xl bg-emerald-700 text-white transition hover:bg-emerald-800 disabled:opacity-40">
              <Icon name="send" className="size-5 rtl:-scale-x-100" />
            </button>
          ) : (
            <button type="button" onClick={mic} aria-label="Microphone"
              className={`grid size-12 shrink-0 place-items-center rounded-xl text-white transition ${listening ? 'animate-pulse bg-rose-600' : 'bg-emerald-700 hover:bg-emerald-800'}`}>
              <Icon name="mic" />
            </button>
          )}
        </form>
        <div aria-live="polite">
          {scan != null && <p className="mut mt-2 text-xs"><span className="font-semibold">{t.receiptReading(scan)}</span> {t.receiptFirst}</p>}
          {hint && <p className="mut mt-2 text-sm">{hint}</p>}
        </div>
        {examples && !many && !pending && !typed && scan == null && (
          <div className="-mx-4 mt-2 flex items-center gap-1.5 overflow-x-auto px-4 [scrollbar-width:none]">
            <span className="mut shrink-0 text-sm">{t.tryThese}</span>
            {EXAMPLES.map(x => (
              <button key={x} onClick={() => { setText(x); setMany(null); }} dir="auto" className="shrink-0 rounded-full bg-slate-100 px-3 py-2 text-sm transition hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700">{x}</button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
