import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { Lang, Tx } from '../types';
import { report, type Period, type Report } from '../lib/finance';
import { money, shortDate, type T } from '../lib/i18n';
import { copyForSheets, downloadCsv, extraTotals, fileBase, pct, printPdf, reportRows, sortedCats } from '../lib/report';
import { Card, EyeButton, Icon, PocketChips, Seg, Stat, TxRow, type PocketOpt } from '../components/ui';

interface Props {
  startWeek?: number; // week to open on: 0 = this week, -1 = last week
  t: T; lang: Lang; name: string; txs: Tx[];
  pockets: PocketOpt[]; balances: Record<string, number>; sel: string; onSel: (id: string) => void; onOpen: (tx: Tx) => void; onMessage: (msg: string) => void; onHide: (hide: boolean) => void;
}

export function Reports({ startWeek = 0, t, lang, name, txs, pockets, balances, sel, onSel, onOpen, onHide, onMessage }: Props) {
  const [kind, setKind] = useState<Period>('week');
  const [offset, setOffset] = useState(startWeek);
  const [copy, setCopy] = useState<'' | 'ok' | 'failed'>('');

  const r = report(txs, kind, offset, sel);
  const cats = sortedCats(r);
  const title = kind === 'week' ? t.weekReport : kind === 'month' ? t.monthReport : t.allReport;
  const extra = extraTotals(r, kind, t, sel, pockets, balances);
  const period = kind === 'month'
    ? shortDate(r.from.toISOString(), lang, { month: 'long', year: 'numeric' })
    : `${shortDate(r.from.toISOString(), lang, kind === 'all' ? { day: 'numeric', month: 'short', year: 'numeric' } : undefined)} – ${shortDate(r.to.toISOString(), lang, { day: 'numeric', month: 'short', year: 'numeric' })}`;
  const pocketOf = (id: string) => pockets.find(p => p.id === id)?.label ?? '';
  const scope = sel === 'all' ? t.all : pocketOf(sel);
  const rows = () => reportRows(r, t, title, period, scope, extra, pocketOf);
  const hasOlder = kind !== 'all' && txs.some(x => new Date(x.date) < r.from);
  const empty = r.list.length === 0;
  const go = (k: Period, o: number) => { setKind(k); setOffset(o); setCopy(''); };

  const arrow = 'grid size-10 place-items-center rounded-xl text-slate-600 transition hover:bg-slate-100 disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800';

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="-mb-2 flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t.nav.reports}</h1>
        <EyeButton t={t} onHide={onHide} />
      </div>
      <Seg value={kind} onChange={k => go(k, 0)} options={[['week', t.perWeek], ['month', t.perMonth], ['all', t.allTime]]} />
      <PocketChips t={t} pockets={pockets} sel={sel} onSel={id => { onSel(id); setCopy(''); }} />

      <div className="flex items-center justify-between">
        <button className={arrow} aria-label={t.prev} disabled={!hasOlder} onClick={() => go(kind, offset - 1)}><Icon name="prev" className="size-5 rtl:-scale-x-100" /></button>
        <p className="font-semibold" aria-live="polite"><bdi>{period}</bdi></p>
        <button className={arrow} aria-label={t.next} disabled={offset >= 0} onClick={() => go(kind, offset + 1)}><Icon name="next" className="size-5 rtl:-scale-x-100" /></button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat label={t.income} value={r.income} t={t} tone="text-emerald-700 dark:text-emerald-400" />
        <Stat label={t.spending} value={r.spending} t={t} />
        <Stat label={t.net} value={r.remaining} t={t} tone={r.remaining < 0 ? 'text-rose-700 dark:text-rose-400' : ''} />
      </div>

      {extra.length > 0 && (
        <Card className="grid gap-1.5 text-sm">
          {extra.map(([l, v]) => <div key={l} className="flex justify-between gap-3"><span className="text-slate-600 dark:text-slate-300">{l}</span><bdi className="font-semibold tabular-nums">{money(v, t)}</bdi></div>)}
        </Card>
      )}

      <Card className="grid gap-1">
        <p className="font-medium">{cats[0] ? t.top(t.cats[cats[0][0]], pct(cats[0][1], r.spending)) : t.quiet}</p>
        {r.noAmount > 0 && <p className="text-sm text-amber-700 dark:text-amber-400">{t.noAmount(r.noAmount)}</p>}
      </Card>

      <Card>
        <h2 className="font-semibold">{t.exportTitle}</h2>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button className="btn-primary" disabled={empty} onClick={async () => { if (!(await printPdf(fileBase(kind, r)))) onMessage(t.printBlocked); }}>PDF</button>
          <button className="btn-primary" disabled={empty} onClick={async () => setCopy((await copyForSheets(rows())) ? 'ok' : 'failed')}>Google Sheets</button>
        </div>
        <p className="mt-2 text-xs mut">{empty ? t.noTx : t.pdfHint}</p>
        {copy && (
          <div role="status" className="mt-3 grid gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100">
            {copy === 'ok' ? (
              <>
                <p><strong>{t.copied}</strong> {t.copiedHelp}</p>
                <a href="https://sheets.new" target="_blank" rel="noreferrer" className="btn-primary text-center">{t.openSheets}</a>
              </>
            ) : <p>{t.copyFailed}</p>}
          </div>
        )}
        <button className="btn-ghost mt-1 w-full text-sm disabled:opacity-40" disabled={empty} onClick={() => downloadCsv(rows(), fileBase(kind, r))}>{t.csv}</button>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
        <DayChart key={`${kind}${offset}${sel}`} r={r} t={t} lang={lang} kind={kind} />
        <Card>
          <h2 className="font-semibold">{t.byCat}</h2>
          <div className="mt-3 grid gap-3">
            {cats.length === 0 && <p className="text-sm mut">{t.quiet}</p>}
            {cats.map(([c, v]) => (
              <div key={c}>
                <div className="flex justify-between text-sm">
                  <span>{t.cats[c]} <span className="mut">{pct(v, r.spending)}%</span></span>
                  <bdi className="tabular-nums">{money(v, t)}</bdi>
                </div>
                <div className="mt-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800">
                  <div className="h-2 rounded-full bg-emerald-600 dark:bg-emerald-500" style={{ width: `${(v / r.spending) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {!empty && (
        <Card>
          <details>
            <summary className="cursor-pointer font-semibold">{t.txCount(r.list.length)}</summary>
            <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
              {[...r.list].reverse().map(x => (
                <TxRow key={x.id} tx={x} t={t} lang={lang} pockets={pockets} view={sel} onClick={() => onOpen(x)} />
              ))}
            </div>
          </details>
        </Card>
      )}

      <p className="text-xs mut">{t.excl}</p>

      {createPortal(<PrintReport r={r} t={{ ...t, hide: false }} lang={lang} name={name} title={title} period={period} scope={scope} extra={extra} pocketOf={pocketOf} />, document.body)}
    </div>
  );
}

/** Spending per day (or per month, all-time). One series, one color; hover, tap or focus a bar to read its exact value. */
function DayChart({ r, t, lang, kind }: { r: Report; t: T; lang: Lang; kind: Period }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...r.bars.map(d => d.spending));
  const day = active == null ? null : r.bars[active];
  const name = (d: Date) => shortDate(d.toISOString(), lang, kind === 'all' ? { month: 'long', year: 'numeric' } : { weekday: 'short', day: 'numeric', month: 'short' });
  const step = Math.ceil(r.bars.length / 8); // keep month labels from colliding

  return (
    <Card>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">{kind === 'all' ? t.byMonth : t.byDay}</h2>
        <p className="text-sm tabular-nums text-slate-600 dark:text-slate-300" aria-live="polite">
          {day && <>{name(day.date)} · <bdi>{money(day.spending, t)}</bdi></>}
        </p>
      </div>
      {max === 0 ? <p className="mt-3 text-sm mut">{t.quiet}</p> : (
        <>
          <p className="mt-3 border-b border-dashed border-slate-200 text-[11px] tabular-nums mut dark:border-slate-700"><bdi>{money(max, t)}</bdi></p>
          <div className="flex h-36" onMouseLeave={() => setActive(null)}>
            {r.bars.map((d, i) => {
              const n = d.date.getDate();
              return (
                <button key={i} tabIndex={d.spending ? 0 : -1} onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onClick={() => setActive(i)}
                  aria-label={`${name(d.date)}: ${money(d.spending, t)}`}
                  className="flex min-w-0 flex-1 flex-col items-center outline-none">
                  <span className="flex w-full flex-1 items-end justify-center border-b border-slate-300 px-px dark:border-slate-600">
                    <span className={`w-full max-w-6 rounded-t ${active === i ? 'bg-emerald-800 dark:bg-emerald-300' : 'bg-emerald-600 dark:bg-emerald-500'}`}
                      style={{ height: `${(d.spending / max) * 100}%`, minHeight: d.spending ? 3 : 0 }} />
                  </span>
                  <span className="h-5 whitespace-nowrap pt-1 text-[11px] leading-4 mut">
                    {kind === 'all' ? (i % step === 0 ? shortDate(d.date.toISOString(), lang, { month: 'short' }) : '')
                      : kind === 'week' ? shortDate(d.date.toISOString(), lang, { weekday: 'short' }) : n === 1 || n % 5 === 0 ? n : ''}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </Card>
  );
}

interface PrintProps { r: Report; t: T; lang: Lang; name: string; title: string; period: string; scope: string; extra: [string, number][]; pocketOf: (id: string) => string }

/** The PDF page: hidden on screen, the only thing printed on this tab (see index.css). */
function PrintReport({ r, t, lang, name, title, period, scope, extra, pocketOf }: PrintProps) {
  const th = 'border-b-2 border-slate-400 py-1.5 pe-2 text-start font-semibold';
  const td = 'border-b border-slate-200 py-1.5 pe-2 align-top';
  const years = r.from.getFullYear() !== r.to.getFullYear(); // a date without its year would be ambiguous
  return (
    <div id="print-report" className="hidden bg-white text-sm text-slate-900 print:block">
      <h1 className="text-2xl font-bold">{t.appName} · {title}</h1>
      <p className="mt-1 text-base"><bdi>{period}</bdi></p>
      <p className="text-slate-600">{[name, `${t.pocket}: ${scope}`, t.createdOn(shortDate(new Date().toISOString(), lang, { day: 'numeric', month: 'long', year: 'numeric' }))].filter(Boolean).join(' · ')}</p>

      <div className="mt-5 grid grid-cols-3 gap-3">
        {([[t.income, r.income], [t.spending, r.spending], [t.net, r.remaining]] as [string, number][]).map(([l, v]) => (
          <div key={l} className="rounded-lg border border-slate-300 p-3">
            <p className="text-slate-600">{l}</p>
            <p className="text-lg font-bold tabular-nums"><bdi>{money(v, t)}</bdi></p>
          </div>
        ))}
      </div>
      {extra.length > 0 && (
        <table className="mt-3 w-full border-collapse"><tbody>
          {extra.map(([l, v]) => <tr key={l}><td className={td}>{l}</td><td className={`${td} font-semibold tabular-nums`}><bdi>{money(v, t)}</bdi></td></tr>)}
        </tbody></table>
      )}
      {r.noAmount > 0 && <p className="mt-2">{t.noAmount(r.noAmount)}</p>}

      <h2 className="mt-6 text-lg font-bold">{t.byCat}</h2>
      {r.spending === 0 ? <p>{t.quiet}</p> : (
        <table className="mt-1 w-full border-collapse">
          <thead><tr><th className={th}>{t.category}</th><th className={th}>{t.amount}</th><th className={th}>%</th></tr></thead>
          <tbody>
            {sortedCats(r).map(([c, v]) => (
              <tr key={c} className="break-inside-avoid"><td className={td}>{t.cats[c]}</td><td className={`${td} tabular-nums`}><bdi>{money(v, t)}</bdi></td><td className={td}>{pct(v, r.spending)}%</td></tr>
            ))}
          </tbody>
        </table>
      )}

      <h2 className="mt-6 text-lg font-bold">{t.txCount(r.list.length)}</h2>
      <table className="mt-1 w-full border-collapse text-xs">
        <thead><tr>{[t.date, t.type, t.category, t.person, t.method, t.pocket, t.amount, t.youWrote].map(h => <th key={h} className={th}>{h}</th>)}</tr></thead>
        <tbody>
          {r.list.map(x => (
            <tr key={x.id} className="break-inside-avoid">
              <td className={`${td} whitespace-nowrap`}>{shortDate(x.date, lang, years ? { day: 'numeric', month: 'short', year: 'numeric' } : undefined)}</td>
              <td className={td}>{t.types[x.type]}</td>
              <td className={td}>{x.category ? t.cats[x.category] : t.none}</td>
              <td className={td}>{x.person || t.none}</td>
              <td className={td}>{x.method ? t.methods[x.method] : t.none}</td>
              <td className={td}>{x.toPocket ? t.transfer(pocketOf(x.pocket) || t.none, pocketOf(x.toPocket)) : pocketOf(x.pocket) || t.none}</td>
              <td className={`${td} whitespace-nowrap tabular-nums`}><bdi>{x.amount == null ? t.none : money(x.amount, t)}</bdi></td>
              <td className={td}><bdi>{x.text}</bdi></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-4 text-xs text-slate-600">{t.excl}</p>
    </div>
  );
}
