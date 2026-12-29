import { useEffect, useState } from 'react';
import type { Lang } from '../types';
import { dict } from '../lib/i18n';
import { FilePick, InstallSteps } from '../components/ui';

export interface OnboardResult { lang: Lang; name: string; openingBalance: number; sample: boolean }

interface Props { initialLang: Lang; onDone: (r: OnboardResult) => void; onRestore: (file: File) => void; error?: string }

export function Onboarding({ initialLang, onDone, onRestore, error }: Props) {
  const [step, setStep] = useState(0);
  const [lang, setLang] = useState(initialLang);
  const [name, setName] = useState('');
  const [opening, setOpening] = useState('3000');
  const [sample, setSample] = useState(true);
  const t = dict[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-6">
      <div className="text-center">
        <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-700 text-3xl shadow-lg">💸</div>
        <h1 className="mt-4 text-2xl font-bold">ميزانيتي · Mezaneyti</h1>
        {step === 0 ? (
          <>
            <p className="mt-2 text-slate-600 dark:text-slate-300" dir="rtl">{dict.ar.tagline}</p>
            <p className="mt-1 text-slate-600 dark:text-slate-300" dir="ltr">{dict.en.tagline}</p>
          </>
        ) : (
          <p className="mt-2 text-slate-600 dark:text-slate-300">{t.tagline}</p>
        )}
      </div>

      {step === 0 ? (
        <div className="grid gap-3">
          <InstallSteps t={t} note={t.iosNew} />
          <p className="text-center text-sm mut">اختار اللغة · Choose your language</p>
          {(['ar', 'en'] as Lang[]).map(l => (
            <button key={l} onClick={() => { setLang(l); setStep(1); }}
              className="rounded-2xl bg-white p-4 text-lg font-semibold shadow-sm ring-1 ring-slate-200 transition hover:ring-emerald-500 dark:bg-slate-900 dark:ring-slate-800">
              {l === 'ar' ? 'العربية' : 'English'}
            </button>
          ))}
          <FilePick className="link rounded-xl py-3 text-center text-sm" label={`${dict.ar.backupHave} · ${dict.en.backupHave}`} onFile={onRestore} />
          {error && <p role="alert" className="text-center text-sm text-rose-700 dark:text-rose-300">{error}</p>}
        </div>
      ) : (
        <form className="grid gap-4 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800"
          onSubmit={e => { e.preventDefault(); onDone({ lang, name: name.trim(), openingBalance: Number(opening) || 0, sample }); }}>
          <label className="grid gap-1.5 text-sm font-medium">{t.name}
            <input className="inp" value={name} onChange={e => setName(e.target.value)} placeholder={t.namePh} autoFocus />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">{t.opening}
            <input className="inp" type="number" inputMode="decimal" min="0" value={opening} onChange={e => setOpening(e.target.value)} />
            <span className="text-xs font-normal mut">{t.openingHint}</span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={sample} onChange={e => setSample(e.target.checked)} className="mt-0.5 size-4 accent-emerald-600" />
            {t.sample}
          </label>
          <button className="btn-primary py-3 text-base">{t.start}</button>
        </form>
      )}
    </main>
  );
}
