// Receipt photos, kept on this device in IndexedDB (localStorage is too small for images). Key = transaction id.
const open = () => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('mezaneyti-photos', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('photos');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});

async function run<R>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<R>): Promise<R> {
  const db = await open();
  try {
    return await new Promise<R>((ok, no) => {
      const tr = db.transaction('photos', mode), q = f(tr.objectStore('photos'));
      tr.oncomplete = () => ok(q.result);
      tr.onerror = tr.onabort = () => no(tr.error);
    });
  } finally {
    db.close();
  }
}

export const putPhoto = (id: string, photo: Blob) => run('readwrite', s => s.put(photo, id));
export const getPhoto = (id: string) => run<Blob | undefined>('readonly', s => s.get(id));

/** Delete the photos of transactions that no longer exist. */
export async function prunePhotos(keep: Set<string>) {
  const gone = (await run('readonly', s => s.getAllKeys())).filter(k => !keep.has(String(k)));
  for (const k of gone) await run('readwrite', s => s.delete(k));
}
