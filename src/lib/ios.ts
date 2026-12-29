// iPhone and iPad: the website installed from Safari ("Add to Home Screen") is the iOS app.
import { native } from './native';

const nav = navigator as Navigator & { standalone?: boolean };
// iPads say they are Macs, but Macs have no touch screen.
export const ios = !native && (/iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1));
export const installed = ios && (nav.standalone === true || matchMedia('(display-mode: standalone)').matches);

/** Offline support for the website. The Android app already carries its own files. */
export function keepOffline() {
  if (native || !import.meta.env.PROD || !('serviceWorker' in nav)) return;
  addEventListener('load', () => { nav.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => { /* works online as before */ }); });
  if (installed) void nav.storage?.persist?.().catch(() => {}); // ask iOS not to clear the data when space is low
}
