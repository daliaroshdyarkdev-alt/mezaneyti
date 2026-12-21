import type { Category, Lang, Tx } from '../types';
import { weekly } from '../lib/finance';
import { money, shortDate, type T } from '../lib/i18n';
import { Card, Stat } from '../components/ui';

export function Summary({ t, lang, txs, scope }: { t: T; lang: Lang; txs: Tx[]; scope?: string }) {
  const w = weekly(txs);
  const max = Math.max(1, ...w.perDay);
  const cats = (Object.entries(w.byCat) as [Category, number][]).sort((a, b) => b[1] - a[1]);
  const incomplete = txs.filter(x => x.incomplete).length;
  const end = new Date().toISOString();

  return (
    <div className="grid grid-cols-1 gap-4">
      <header>
        <h1 className="text-2xl font-bold">{t.week}{scope && <span className="text-emerald-700 dark:text-emerald-400"> · {scope}</span>}</h1>
        <p className="text-sm text-slate-500"><bdi>{shortDate(w.start.toISOString(), lang)} – {shortDate(end, lang)}</bdi></p>
      </header>

      <div className="grid grid-cols-3 gap-3">
        <Stat label={t.income} value={w.income} t={t} tone="text-emerald-600 dark:text-emerald-400" />
        <Stat label={t.spending} value={w.spending} t={t} />
        <Stat label={t.net} value={w.remaining} t={t} tone={w.remaining < 0 ? 'text-rose-600' : ''} />
      </div>

      <Card className="grid gap-1">
        <p className="font-medium">{cats[0] ? t.top(t.cats[cats[0][0]], Math.round((cats[0][1] / w.spending) * 100)) : t.quiet}</p>
        {incomplete > 0 && <p className="text-sm text-amber-700 dark:text-amber-400">{t.incompleteN(incomplete)}</p>}
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <h2 className="font-semibold">{t.byDay}</h2>
          <div className="mt-4 flex h-36 items-stretch gap-2">
            {w.days.map((d, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1" title={money(w.perDay[i], t)}>
                <div className="flex w-full flex-1 items-end">
                  <div className="w-full rounded-md bg-emerald-500" style={{ height: `${(w.perDay[i] / max) * 100}%`, minHeight: w.perDay[i] ? 4 : 0 }} />
                </div>
                <span className="text-[11px] text-slate-500">{shortDate(d.toISOString(), lang, { weekday: 'short' })}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h2 className="font-semibold">{t.byCat}</h2>
          <div className="mt-3 grid gap-3">
            {cats.length === 0 && <p className="text-sm text-slate-500">{t.quiet}</p>}
            {cats.map(([c, v]) => (
              <div key={c}>
                <div className="flex justify-between text-sm"><span>{t.cats[c]}</span><bdi className="tabular-nums">{money(v, t)}</bdi></div>
                <div className="mt-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800">
                  <div className="h-2 rounded-full bg-teal-500" style={{ width: `${(v / w.spending) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <p className="text-xs text-slate-500">{t.excl}</p>
    </div>
  );
}
