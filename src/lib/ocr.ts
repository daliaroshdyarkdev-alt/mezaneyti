// Reads the text of a receipt photo on the user's own device (Tesseract, WebAssembly). The photo is never uploaded.
// Everything here is loaded on first use and served with the app itself, not from a CDN.
import type { Worker } from 'tesseract.js';

const canvasOf = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
};

async function open(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode(); // also applies the camera's rotation
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A small JPEG to keep with the entry. Throws if the file isn't an image the browser can open. */
export async function shrink(file: Blob, max = 1400): Promise<Blob> {
  const img = await open(file);
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = canvasOf(img.naturalWidth * k, img.naturalHeight * k);
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('encode'))), 'image/jpeg', 0.75));
}

/** Greyscale at a readable size, with shadows flattened by dividing by the local background. */
async function prepare(file: Blob): Promise<HTMLCanvasElement> {
  const img = await open(file);
  const long = Math.max(img.naturalWidth, img.naturalHeight);
  const k = Math.min(2400 / long, Math.max(1, 1100 / img.naturalWidth));
  const c = canvasOf(img.naturalWidth * k, img.naturalHeight * k);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);

  const small = canvasOf(c.width / 48, c.height / 48);
  small.getContext('2d')!.drawImage(c, 0, 0, small.width, small.height);
  const back = canvasOf(c.width, c.height);
  const b = back.getContext('2d', { willReadFrequently: true })!;
  b.imageSmoothingQuality = 'high';
  b.drawImage(small, 0, 0, c.width, c.height);

  const px = g.getImageData(0, 0, c.width, c.height), bg = b.getImageData(0, 0, c.width, c.height).data, d = px.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11, m = bg[i] * 0.3 + bg[i + 1] * 0.59 + bg[i + 2] * 0.11;
    d[i] = d[i + 1] = d[i + 2] = Math.min(255, (v / Math.max(m, 1)) * 245);
  }
  g.putImageData(px, 0, 0);
  return c;
}

let ready: Promise<Worker> | null = null;
let report: (p: number) => void = () => {};
let fail: (e: unknown) => void = () => {};

async function start(): Promise<Worker> {
  const [{ createWorker }, { simd }, workerUrl, simdUrl, plainUrl] = await Promise.all([
    import('tesseract.js'),
    import('wasm-feature-detect'),
    import('tesseract.js/dist/worker.min.js?url').then(m => m.default),
    import('tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url').then(m => m.default),
    import('tesseract.js-core/tesseract-core-lstm.wasm.js?url').then(m => m.default),
  ]);
  const abs = (u: string) => new URL(u, document.baseURI).href;
  return createWorker(['ara', 'eng'], 1, {
    workerPath: abs(workerUrl),
    corePath: abs((await simd()) ? simdUrl : plainUrl),
    langPath: abs('tess'), // public/tess: Arabic and English data
    workerBlobURL: false,
    cacheMethod: 'none', // the browser already caches these files
    logger: m => report(m.status === 'recognizing text' ? m.progress : 0),
    errorHandler: e => fail(e), // start-up errors are only reported here; createWorker itself never rejects on them
  });
}

// Also give up after this long with no news from the reader (e.g. a connection that hangs).
// Generous, because the first use downloads about 9 MB, possibly over slow mobile data.
const QUIET_MS = 180_000;

/** The receipt's text, line by line. onProgress gets 0 to 1. */
export async function readText(file: Blob, onProgress: (p: number) => void = () => {}): Promise<string> {
  const image = await prepare(file);
  let timer = 0;
  const stalled = new Promise<never>((_, no) => {
    fail = no;
    report = p => { clearTimeout(timer); timer = window.setTimeout(() => no(new Error('stalled')), QUIET_MS); onProgress(p); };
    report(0);
  });
  ready ??= start();
  const mine = ready;
  try {
    return await Promise.race([mine.then(w => w.recognize(image, { rotateAuto: true })).then(r => r.data.text), stalled]);
  } catch (e) {
    if (ready === mine) ready = null; // e.g. offline on first use: start afresh next time
    void mine.then(w => w.terminate(), () => {});
    throw e;
  } finally {
    clearTimeout(timer);
    report = fail = () => {};
  }
}
