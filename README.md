# Mezaneyti · ميزانيتي

## How to run

Live (auto-deployed from `main` via GitHub Pages): https://daliaroshdyarkdev-alt.github.io/mezaneyti/

Locally:

```
npm install
npm run dev
```

Open http://localhost:5173. `npm run build` type-checks and builds to `dist/`. Requires Node 18+.

Android app: `npm run apk` builds `android/out/mezaneyti.apk` (needs Java 17 and the Android SDK, no Gradle). It is signed with the key in `android/signing/`, which is not in git: keep a copy of that folder, because phones refuse updates signed with another key.

iPhone app: open the live link in Safari → Share → Add to Home Screen. There is no file to download: Apple only allows installs through the App Store, TestFlight (both need a paid developer membership) or this way.

## What is implemented

- Bilingual onboarding (Arabic/English, name, opening balance, optional sample data).
- Home: current balance, today's spending, this month's income, spending and money left, what you owe or are owed, a card per pocket, and the latest five transactions. The entry bar (type, speak or add a receipt) stays within thumb reach at the bottom on phones.
- All transactions ("عرض الكل"): grouped by day with each day's spending, search, filters by pocket and kind, and swipe to edit or delete. Entries that need details have their own filter, and saving one opens the next.
- Quick capture with text and a microphone (browser speech recognition, `ar-EG` / `en-US`). It understands Egyptian Arabic, Franco-Arabic, English and mixed input, including Arabic digits.
- Extraction of amount, type (expense, income, sent to someone, between my accounts, borrowed, lent, repaid, got repaid), category, payment method (cash, InstaPay, mobile wallet, card, bank) and person.
- Several transactions in one sentence ("دفعت 80 أوبر و150 أكل") become separate entries, each with its own category and pocket, and one Undo removes them together. If it isn't clear how the amounts belong together ("80 cash and 150 visa", "2 coffee 80"), the app asks before saving. Quantities, dates, percentages and phone numbers aren't read as money.
- Every entry is saved immediately. If details are missing, the app asks one short combined question, with "Answer later" (the entry is marked incomplete) and "Edit".
- Pockets (separate budgets): Household and Personal by default; add as many as you like (with ready-made ones such as savings, children, car and travel), rename or delete them, and set each starting balance in Settings. A pocket can have a monthly spending limit; its bar on Home then shows how much of that limit is spent (no limit, no bar). Tap a pocket card on Home to see only that pocket, and balances, totals, the list and the reports follow. Each pocket has a short description ("خضار، فواتير، إيجار"). A new entry's pocket is chosen in this order: named in the sentence ("120 خضار للبيت") → the pocket being viewed → the one pocket whose description matches the sentence or its category. If it's still unclear, the clarification question also asks "which pocket?" with one-tap pocket buttons.
- Receipt photos: take or choose a photo and the app reads the total, date, shop, category and payment method on the device (Tesseract, Arabic + English, about 9 MB downloaded on first use). The total is cross-checked against the rest of the receipt (cash minus change, subtotal, sum of items). You always check the result before it's saved, and the photo is kept with the entry in IndexedDB.
- Transfers between pockets, by sentence ("حولت 500 من البيت لشخصي", "move 500 from household to personal") or with the button on Home. They change both pockets' balances but not the total, and never count as spending or income. If the source pocket is unclear, the app asks.
- Edit screen with a large amount, one-tap category and pocket buttons and an always visible Save; type, payment method, date and note are under "More". Delete, and undo for every change.
- Eye button that hides every amount on screen (exports keep the real numbers), and a light vibration on save where the browser supports it.
- Installable icon (web app manifest) with two Android shortcuts: record by voice (`?do=voice`) and type an entry (`?do=type`).
- Two reminder cards on Home, each with a switch in Settings: a weekly summary from Saturday for the week that just ended (spending, change against the week before, top category, the pocket closest to its limit, entries to review), and a daily review from 8 PM, only when an entry needs details. They appear when the app is open; the Android app also sends them as notifications.
- Android app (`android/`, Android 8+): the same app, working offline, plus notifications for the two reminders, two home-screen widgets (amounts hidden unless you turn them on), an app lock with fingerprint, face or phone PIN, the phone's own voice window and camera, sharing of exports, and saving reports as PDF.
- iPhone and iPad: the website installs from Safari as a full-screen app that opens without internet (`sw.js`; the receipt reader works offline after its first use). Files go through the iPhone's share window, and the mic button opens the keyboard, whose own microphone does the listening. The app shows the install steps in iPhone browsers.
- Backup file: one file with the settings, pockets, entries and receipt photos. Restoring adds what is missing and never changes or removes what is already there. It is also how to move from the website to the Android app.
- Reports, weekly (Saturday to Friday), monthly or all time, with previous/next navigation and a pocket filter: income, spending, net, spending by day and by category, the transactions, money moved between pockets, and (all time) each pocket's balance.
- Report downloads (use All time to export everything): PDF (through the browser's "Save as PDF" print window), Google Sheets (copies the report as cells to paste into a new sheet) and a CSV file that Google Sheets can import.
- Settings: language (RTL for Arabic, LTR for English), light/dark mode, profile, reload sample data, delete everything.
- Balances and totals are plain deterministic JavaScript (`src/lib/finance.ts`). Transfers between your own accounts never count as spending or income. Loans move the balance but are not income or spending. Entries without an amount are left out of totals.
- Data is stored in `localStorage` (receipt photos in IndexedDB).

## What is mocked

- The "AI" is a local rule-based parser (`src/lib/parser.ts`). The service in `src/services/assistant.ts` is the plug-in point for a real model: set `VITE_ASSISTANT_URL` to your own backend endpoint (`POST {text, lang}` → `{type, amount, category, method, person}`). Its output is validated, and the app falls back to the local parser if the call fails. API keys stay on that backend and never reach the app.
- Voice input uses the browser's built-in speech recognition (works in Chrome and Edge, not in Firefox).
- Receipt reading is free text recognition plus rules, not an AI model. Clear printed receipts work well; Eastern Arabic digits (١٢٣), handwriting and crumpled or blurry receipts often don't, and then the app asks you to type the total.
- Google Sheets export is copy-and-paste or CSV: there is no Google sign-in, so the app cannot create the sheet by itself.
- Notifications, widgets and the app lock exist only in the Android app. On the website and the installed iPhone app, reminders are cards inside the app, and the eye button is not a lock.
- Backups are saved by hand and the file isn't encrypted. There is no automatic cloud backup yet, and no App Store version.
- No accounts, sync, bank or SMS integration. The sample transactions are made up.

## Recommended next three steps

1. Connect a real LLM through a small backend proxy behind `AssistantService`, and grow the Egyptian test phrases into an automated test suite.
2. Track separate accounts and wallets (cash, bank, InstaPay, Vodafone Cash) with their own balances, plus per-person debt tracking.
3. Add automatic cloud backup, then publish the Android app on Google Play and make an iPhone version.
