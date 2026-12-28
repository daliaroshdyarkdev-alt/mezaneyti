// A single file with everything: settings, pockets, entries and receipt photos. Used to move to a new phone or to the Android app.
import type { Pocket, Settings, Tx } from '../types';
import { CATEGORIES, METHODS, TYPES } from '../types';
import { missingFields } from './finance';
import { localDay } from './i18n';
import { getPhoto } from './photos';
import { saveFile } from './report';
import type { State } from './store';

export interface Backup { settings: Partial<Settings> & { pockets: Pocket[] }; txs: Tx[]; photos: Record<string, Blob> }

const asUrl = (b: Blob) => new Promise<string>((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result));
  r.onerror = () => no(r.error);
  r.readAsDataURL(b);
});

export async function saveBackup({ settings, txs }: State) {
  const photos: Record<string, string> = {};
  for (const x of txs) {
    if (!x.receipt) continue;
    const b = await getPhoto(x.id).catch(() => undefined);
    if (b) photos[x.id] = await asUrl(b);
  }
  saveFile(`mezaneyti-backup-${localDay(new Date())}.json`, 'application/json', JSON.stringify({ app: 'mezaneyti', version: 1, settings, txs, photos }));
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** Checks every field, so a damaged or edited file can't break the saved data. Throws if it isn't a backup. */
export async function readBackup(file: Blob): Promise<Backup> {
  const d = JSON.parse(await file.text());
  if (d?.app !== 'mezaneyti' || !Array.isArray(d.txs) || !Array.isArray(d.settings?.pockets)) throw new Error('not a backup');
  const pockets = (d.settings.pockets as any[]).filter(p => str(p?.id)).map((p): Pocket => ({
    id: p.id, name: str(p.name), desc: str(p.desc), opening: n(p.opening), ...(n(p.limit) > 0 && { limit: p.limit }),
  }));
  if (!pockets.length) throw new Error('no pockets');
  const known = (id: unknown) => pockets.some(p => p.id === id);
  const txs = (d.txs as any[]).filter(x => str(x?.id) && TYPES.includes(x.type) && !Number.isNaN(Date.parse(x.date))).map((x): Tx => {
    const tx: Tx = {
      id: x.id, type: x.type, amount: n(x.amount) > 0 ? x.amount : null,
      category: CATEGORIES.includes(x.category) ? x.category : null, method: METHODS.includes(x.method) ? x.method : null,
      person: str(x.person) || null, pocket: known(x.pocket) ? x.pocket : '', text: str(x.text), date: new Date(x.date).toISOString(), incomplete: false,
      ...(known(x.toPocket) && { toPocket: x.toPocket }), ...(str(x.note) && { note: x.note }), ...(x.receipt === true && { receipt: true }),
    };
    return { ...tx, incomplete: missingFields(tx).length > 0 };
  });
  if (txs.length < d.txs.length) throw new Error('damaged entries'); // never drop an entry silently
  const photos: Record<string, Blob> = {};
  for (const [id, url] of Object.entries(d.photos ?? {})) {
    if (typeof url === 'string' && url.startsWith('data:image/')) photos[id] = await (await fetch(url)).blob();
  }
  const s = d.settings;
  return {
    txs, photos,
    settings: {
      pockets, name: str(s.name), ...(['ar', 'en'].includes(s.lang) && { lang: s.lang }), ...(['light', 'dark'].includes(s.theme) && { theme: s.theme }),
      hide: s.hide === true, weeklyOff: s.weeklyOff === true, dailyOff: s.dailyOff === true, weekSeen: str(s.weekSeen), reviewSeen: str(s.reviewSeen),
    },
  };
}
