// Service worker: lets the installed app open without internet. vite.config.ts fills in the three lists at build time.
// Online, pages always come from the network first, so a refresh still shows the newest version.
const VERSION = '__VERSION__';
const FILES = __FILES__; // everything the app needs to open and work
const BIG = __BIG__; // the receipt reader: kept after its first use
const APP = `mezaneyti-app-${VERSION}`, KEEP = 'mezaneyti-big'; // the prefix matters: other sites can share this address
const HOME = new URL('./', location).href;
const urls = list => list.map(f => new URL(f, HOME).href);

self.addEventListener('install', e => e.waitUntil((async () => {
  const page = await fetch(HOME, { cache: 'reload' });
  // Just after publishing, the server may still send the old page. Fail and let the browser try again later.
  if (!page.ok || !(await page.clone().text()).includes('__ENTRY__')) throw new Error('page and files do not match yet');
  const c = await caches.open(APP);
  await c.addAll(urls(FILES).map(u => new Request(u, { cache: 'reload' })));
  await c.put(HOME, page);
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('mezaneyti-app-') && k !== APP) await caches.delete(k);
  const big = await caches.open(KEEP), now = urls(BIG);
  for (const r of await big.keys()) if (!now.includes(r.url)) await big.delete(r);
  await self.clients.claim();
})()));

async function page(request) {
  const saved = await (await caches.open(APP)).match(HOME);
  if (!saved) return fetch(request);
  let timer;
  const slow = new Promise(ok => { timer = setTimeout(ok, 3000); });
  const r = await Promise.race([fetch(request.url, { cache: 'no-cache' }).catch(() => null), slow]);
  clearTimeout(timer);
  return r && r.ok ? r : saved;
}

async function file(request) {
  const saved = (await (await caches.open(APP)).match(request.url)) || (await (await caches.open(KEEP)).match(request.url));
  if (saved) return saved;
  const r = await fetch(request);
  if (r.status === 200 && urls(BIG).includes(request.url)) {
    const copy = r.clone();
    await caches.open(KEEP).then(c => c.put(request.url, copy)).catch(() => {}); // storage full: still usable online
  }
  return r;
}

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || !r.url.startsWith(HOME)) return;
  e.respondWith(r.mode === 'navigate' ? page(r) : file(r));
});
