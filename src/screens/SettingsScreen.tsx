import type { Settings } from '../types';
import type { T } from '../lib/i18n';
import { Card, Label, Seg } from '../components/ui';

interface Props { s: Settings; t: T; set: (p: Partial<Settings>) => void; onDemo: () => void; onClear: () => void }

export function SettingsScreen({ s, t, set, onDemo, onClear }: Props) {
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
        <Label>{t.profile}</Label>
        <input className="inp" value={s.name} onChange={e => set({ name: e.target.value })} placeholder={t.namePh} aria-label={t.namePh} />
        <label className="grid gap-1.5 text-sm">{t.opening}
          <input className="inp" type="number" inputMode="decimal" value={s.openingBalance}
            onChange={e => set({ openingBalance: Number(e.target.value) || 0 })} />
        </label>
      </Card>
      <Card className="grid gap-2">
        <Label>{t.data}</Label>
        <button className="btn-ghost text-start" onClick={() => confirm(t.confirmDemo) && onDemo()}>{t.resetDemo}</button>
        <button className="btn-ghost text-start text-rose-600 dark:text-rose-400" onClick={() => confirm(t.confirmClear) && onClear()}>{t.clearAll}</button>
      </Card>
    </div>
  );
}
