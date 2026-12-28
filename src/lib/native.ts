// The Android app (android/) shows this same web app and adds what a browser page can't do.
// `native` is undefined in a normal browser. Java side: android/app/src/main/java/app/mezaneyti/MainActivity.java.
interface Bridge {
  print(name: string): void;
  share(name: string, mime: string, text: string): void;
  copy(text: string): void;
  sync(json: string): void;
  listen(lang: string): void;
  pickPhoto(): void;
  keyboard(): void;
  takeStart(): string;
  lock(): 'on' | 'off' | 'none'; // none = the phone itself has no PIN, pattern or fingerprint
  setLock(on: boolean): void;
  notifications(): 'on' | 'off' | 'ask';
  askNotifications(): void;
}

/** Called from Java. */
interface Hooks {
  voice(text: string, error: string): void;
  photo(url: string): void;
  start(): void;
  back(): boolean;
  changed(): void; // lock or notification permission
}

const w = window as unknown as { MezaneytiNative?: Bridge; mez: Hooks; SpeechRecognition?: unknown };
export const native = w.MezaneytiNative;
export const hooks: Hooks = { voice() {}, photo() {}, start() {}, back: () => false, changed() {} };

if (native) {
  w.mez = hooks;
  // Android's web view has no speech recognition, so the phone's own voice window stands in for it.
  let current: any = null;
  w.SpeechRecognition = class {
    lang = 'ar-EG';
    start() { current = this; native.listen(this.lang); }
    stop() {}
  };
  hooks.voice = (text, error) => {
    const r = current;
    current = null;
    if (!r) return;
    if (text) r.onresult?.({ results: [[{ transcript: text }]] });
    else if (error) r.onerror?.({ error });
    r.onend?.();
  };
}
