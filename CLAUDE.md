# Mezaneyti · ميزانيتي

Prototype AI personal-finance assistant for individuals in Egypt. Users log money in natural sentences (Egyptian Arabic, Franco-Arabic, English, mixed).
React 18 + TypeScript + Vite 6 + Tailwind v4. Data in localStorage, no backend.

## Commands
- Run: `npm run dev` (http://localhost:5173)
- Build / type-check: `npm run build`
- Android APK: `npm run apk` → `android/out/mezaneyti.apk`; `node android/build.mjs --test` makes a debuggable one after `npm run build`. Commit first: the version code is the number of commits.

## Layout
- `src/lib/finance.ts`: all balance/total math. Deterministic, never AI.
- `src/lib/parser.ts`: local rule-based extraction (keyword tables) and clarification-answer merge.
- `src/lib/split.ts`: splits one sentence into several entries; `sure: false` means the app must ask. Which numbers are money is decided by `amountsIn` in `parser.ts`.
- `src/lib/pockets.ts`: pockets (budgets) and `choosePocket` (name in sentence > selected chip > description match > '' = ask).
- `src/lib/report.ts`: report rows, CSV, copy for Google Sheets, print-to-PDF. Period math (`report`, `periodRange`) is in `finance.ts`; weeks run Saturday to Friday.
- `src/lib/reminders.ts`: when the weekly summary and daily review cards are due; `ReminderCard.tsx` draws them.
- `src/lib/ocr.ts`: on-device photo reading (Tesseract, loaded on first use; language data in `public/tess`, no CDN). `src/lib/receipt.ts`: finds total/date/shop/category in that text, with cross-checks. `src/lib/photos.ts`: photos in IndexedDB by transaction id.
- `android/`: plain Java around a WebView, no Gradle or libraries. `src/lib/native.ts` is the bridge (`native` is undefined in browsers); `MainActivity.java` is its other side. `src/lib/snapshot.ts` computes all texts and sums for the widget and notifications; Java only displays them. `android/signing/` is the release key: never commit, delete or recreate it. Never change `HOST` or the package name, or users lose their data.
- `sw.js` (project root): offline support; `vite.config.ts` fills in the file list at build. Off in dev and in the Android app. Pages are network-first so a refresh shows the newest version.
- `src/lib/ios.ts`: `ios` / `installed` (iPhone web app from Safari). iPhone installs keep separate data from Safari. Inputs need at least 16px text or iPhones zoom in.
- `src/lib/backup.ts`: backup file and its validation; restoring only adds.
- `src/services/assistant.ts`: `AssistantService` interface; swap in a real AI via `VITE_ASSISTANT_URL`.
- `src/lib/i18n.ts`: all UI strings (en/ar), Egyptian, friendly, non-judgmental tone.
- `src/components/QuickCapture.tsx`: entry bar, docked above the tab bar on phones and a normal card from `md` up. `PocketCards.tsx`: pocket cards; the bar means "spent this month out of the pocket's `limit`" and shows only when a limit is set.
- `src/screens/*`, `src/components/*`: UI. `History.tsx` is the full transaction list; `SwipeRow.tsx` adds swipe actions to a row.

## Conventions
- Pocket transfers are `internal` entries with `toPocket` (source in `pocket`); use `effect(tx, view)` for their sign and `inPocket` to filter. `detectTransfer` in `pockets.ts` finds them in a sentence.
- Internal transfers (`internal`) never count as spending or income; loans are not income or spending.
- Use logical Tailwind classes (`ms-`, `pe-`, `text-start`) so RTL works; Arabic sets `dir="rtl"` on `<html>`.
- Amounts on screen go through `money(n, t)` or `show(n, t)` so the eye button (`settings.hide` → `t.hide`) can mask them. Saved text, exports and print use `num` or `{ ...t, hide: false }`.
- Text contrast is at least 4.5:1 in light and dark: use the `mut` (secondary text), `ph` (placeholder) and `link` utilities from `index.css`, not `text-slate-400/500` or `text-emerald-600`.
- Single-column grids need `grid-cols-1` so they don't overflow on mobile.
- Never drop an amount silently: split it, ask, or leave the field blank.
- Receipts are never saved without the user checking them; if the total can't be read, leave it blank rather than guess.
- Keep dependencies minimal.
