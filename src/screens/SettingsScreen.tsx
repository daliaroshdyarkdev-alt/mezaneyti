import type { Pocket, Settings } from '../types';
import type { T } from '../lib/i18n';
import { pocketLabel } from '../lib/pockets';
import { uid } from '../lib/store';
import { Card, Label, Seg } from '../components/ui';

interface Props {
  s: Settings; t: T; set: (p: Partial<Settings>) => void;
  onDeletePocket: (id: string) => void; onDemo: () => void; onClear: () => void;
}

export function SettingsScreen({ s, t, set, onDeletePocket, onDemo, onClear }: Props) {
  const upd = (id: string, p: Partial<Pocket>) => set({ pockets: s.pockets.map(x => (x.id === id ? { ...x, ...p } : x)) });

  return (
    <div className="grid max-w-md grid-cols-1 gap-4">
      <h1 className="text-2xl font-bold">{t.nav.settings}</h1>
      <Card>
        <Label>{t.language}</Label>
        <Seg value={s.lang} onChange={lang => set({ lang })} options={[['ar', 'العربية'], ['en', 'English']]} />
      </Card>
      <Card>
        <Label>{t.theme}</Label>
        <Seg value={s.theme} onChange={theme => set({ theme })} options={[['light', `☀️ ${t.light}`], ['dark', `🌙 ${t.dark}`]]} />
      </Card>

      <Card className="grid gap-3">
        <div>
          <Label>{t.pocketsTitle}</Label>
          <p className="-mt-1 text-xs text-slate-500">{t.pocketsHint}</p>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_7rem_2.5rem] gap-2 px-2 text-xs text-slate-500">
          <span>{t.pocketName}</span><span>{t.pocketOpening}</span>
        </div>
        {s.pockets.map(p => {
          const other = s.pockets.find(x => x.id !== p.id);
          return (
            <div key={p.id} className="grid gap-2 rounded-xl bg-slate-50 p-2 dark:bg-slate-800/50">
              <div className="grid grid-cols-[minmax(0,1fr)_7rem_2.5rem] items-center gap-2">
                <input className="inp" value={p.name} placeholder={pocketLabel(p, t)} aria-label={t.pocketName} dir="auto"
                  onChange={e => upd(p.id, { name: e.target.value })} />
                <input className="inp" type="number" inputMode="decimal" value={p.opening} aria-label={t.pocketOpening}
                  onChange={e => upd(p.id, { opening: Number(e.target.value) || 0 })} />
                <button disabled={!other} aria-label={`${t.del} ${pocketLabel(p, t)}`}
                  onClick={() => other && confirm(t.confirmDelPocket(pocketLabel(p, t), pocketLabel(other, t))) && onDeletePocket(p.id)}
                  className="grid size-10 place-items-center rounded-xl text-rose-600 transition hover:bg-rose-50 disabled:opacity-30 dark:text-rose-400 dark:hover:bg-rose-950">
                  ✕
                </button>
              </div>
              <label className="grid gap-1 text-xs text-slate-500">{t.pocketDesc}
                <input className="inp text-sm" value={p.desc} placeholder={t.pocketDescPh} dir="auto"
                  onChange={e => upd(p.id, { desc: e.target.value })} />
              </label>
            </div>
          );
        })}
        <button className="btn-ghost text-start text-emerald-700 dark:text-emerald-400"
          onClick={() => set({ pockets: [...s.pockets, { id: uid(), name: t.newPocket, desc: '', opening: 0 }] })}>
          + {t.addPocket}
        </button>
      </Card>

      <Card className="grid gap-3">
        <Label>{t.profile}</Label>
        <input className="inp" value={s.name} onChange={e => set({ name: e.target.value })} placeholder={t.namePh} aria-label={t.namePh} />
      </Card>
      <Card className="grid gap-2">
        <Label>{t.data}</Label>
        <button className="btn-ghost text-start" onClick={() => confirm(t.confirmDemo) && onDemo()}>{t.resetDemo}</button>
        <button className="btn-ghost text-start text-rose-600 dark:text-rose-400" onClick={() => confirm(t.confirmClear) && onClear()}>{t.clearAll}</button>
      </Card>
    </div>
  );
}
