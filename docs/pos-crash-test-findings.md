# Till crash test: findings

Tested on 25 Dec 2026 against `b901511`, to answer one question: **what could break or crash in a real shop?**
No product code was changed. **Fixed so far:** 3, 4, 5, 6 and 16. Tick each one when it's fixed and checked, and write the commit beside it.

**In short:** completed sales are very safe, but don't put the app in a real shop until the 6 main problems are fixed.

**Not tested:** a real tablet, a real printer, or a real shop network. Everything ran on a test computer with the real till code, the real server and a test database.

| # | Done | Problem | What the shop sees | How sure |
|---|---|---|---|---|
| 1 | [ ] | A printer problem freezes the till | The next sale hangs on Complete | Read in the code and simulated. Check on the tablet |
| 2 | [ ] | One screen error takes down the whole app | Blank screen, open bills lost | Seen, by forcing an error |
| 3 | [x] | Several tills jam the server | Slow uploads, Admin sales fail | Seen, and the fix tried |
| 4 | [x] | A till unpairs itself | "This till has been switched off" | Seen, by forcing the bad moment |
| 5 | [x] | Menu and price updates silently stop | Old prices until the app restarts | Seen |
| 6 | [x] | Fake QR orders show on every till | Orders from tables that don't exist | Seen |
| 7–16 | [ ] | Smaller problems | See below | See below |

---

## The 6 main problems

### 1. A printer problem freezes the till
- **Example:** The printer is switched off. Ravi's bill tries to print. Priya is next and pays cash, but Complete hangs for about 4.5 seconds, or longer with a Bluetooth printer.
- **Why:** Printing and saving share one queue, so Priya's sale waits behind Ravi's stuck receipt.
- **Where:** `apps/pos/modules/zenzoo-devices/android/src/main/java/expo/modules/zenzoodevices/ZenzooDevicesModule.kt:185` (`send`) and `:215` (`status`). They block Expo's shared `AsyncFunctionQueue`, which `expo-sqlite` and `expo-secure-store` also use. A Bluetooth write has no time limit, and the USB permission prompt can wait 60 seconds.
- **Fix:** Give the printer module its own queue (`runOnQueue`) and put a time limit on writes. Needs a new APK.
- **Built 26 Dec 2026, to be ticked after the tablet check:** everything that waits for a printer runs on its own background thread, and a printer that takes no data for 10 seconds is given up on (Bluetooth connecting too). A receipt that got stuck is never sent again by itself. `runOnQueue` can't take a custom queue in this Expo version, so the functions use `Coroutine` with `Dispatchers.IO`. Checked with the real Kotlin code against pretend network printers: with a stuck printer a sale waited over 14 seconds before, under 10 ms now. Bluetooth and USB only compile-checked. Needs a new APK, not an over-the-air update.
- **Check on the tablet:** Switch the printer off, print a receipt, then complete another sale straight away. Also pull the paper or walk out of Bluetooth range during a receipt.

### 2. One screen error takes down the whole app
- **Example:** A cashier has 12 items on a bill and one small part of the screen fails. The app goes blank or closes, and all 12 items must be scanned again.
- **Why:** Nothing contains the error to that one part, and unfinished bills are only held in temporary memory. Nobody is told it happened either.
- **Where:** `apps/pos/app/_layout.tsx` has no `ErrorBoundary`. Open bills live only in `useState` (`apps/pos/features/billing/usePosBills.ts:121`). There is no crash reporting.
- **Fix:** Add a "Something went wrong, tap to continue" screen, save open bills on the tablet (item 4 of [pos-mvp-checklist.md](pos-mvp-checklist.md)), and add crash reporting such as Sentry.
- **Part fixed 26 Dec 2026:** open bills are saved on the tablet at every change and come back after the app is closed, until they are paid or voided. Bills can also be named ("Table 4"). Guarded by `apps/pos/test/openBills.test.ts`; needs the next app version; not yet tried on a tablet.
- **Part fixed 26 Dec 2026:** a screen that fails is replaced by "Something went wrong" with Continue, which goes back to billing without a PIN; if it fails again within 10 seconds, Restart app is offered (`apps/pos/components/ErrorScreen.tsx`; a new route in `app/` should export it as `ErrorBoundary`). Checked in a browser with forced errors, not yet on a tablet. It only catches errors while a screen is drawn, not in a button tap or background work.
- **Still open:** crash reporting.
- **Note:** Normal use never caused this in testing. The error was forced.

### 3. Several tills jam the server
- **Example:** A store has 4 tills and the internet returns after an hour. All 4 send their cash sales together and the server crawls. Someone making a sale in Admin sees "Something went wrong".
- **Why:** Every cash sale updates the same cash drawer total. Two sales each hold part of it and wait for the other.
- **Where:** `prisma/migrations/20261216000000_confirmed_negative_balance/migration.sql:22`. `adjust_account_balance` uses `FOR UPDATE`, which clashes with the `KEY SHARE` lock from the `sale_payments` → `payment_accounts` foreign key. Postgres reports deadlock `40P01`.
- **Fixed 25 Dec 2026**, in three parts:
  1. A lighter lock (`FOR NO KEY UPDATE`), so payments into one account no longer block each other.
  2. Split payments, transfers, cancelled sales and expenses that switch account lock their accounts in one fixed order. Payments are still listed in the order they were entered.
  3. If the database still cancels a save to end a jam, the server runs it again, up to 4 times (`server/api/src/shared/retryDeadlock.ts`).
- **Goes live when:** the migration `20261227000000_account_lock_order` has run on the database, **before** the new server starts. The till app doesn't change.
- **Guarded by:** `qa/flows/m12-same-moment.mjs`. On the old code, 44 of 48 split sales failed; now none do, and every account balance matches.

| 4 tills sending cash sales together | Before | With part 1 of the fix |
|---|---|---|
| Till sales | 40 not finished after 40 seconds | 120 saved in 1 second |
| Admin sales at the same time | None finished in 20 seconds | 6 of 6 worked, each under 0.2 seconds |

Two tills together were fine (60 sales in 1 second). No till sales are lost: they wait and are sent again.

### 4. A till unpairs itself
- **Example:** The app freezes, so the cashier force-closes it at an unlucky moment. On reopening it says "This till has been switched off", and nobody can sell until an admin pairs it again. Unsent sales stay safe.
- **Why:** The till regularly swaps its old key for a new one, and starts using the new one before storing it. If it closes in between, it comes back with the old key, and the server treats that key as stolen.
- **Where:** `saveSession` in `apps/pos/services/api/deviceSession.ts` set `cached` before `writeSecret` finished, although its comment said the opposite. The server's `rotate_pos_refresh_token` then revokes the till.
- **Fixed 25 Dec 2026:** the new key is stored first, and only then used. A failed save is tried 3 times; if it still fails, the till keeps its old key and its queued work, and tries to save the same new key later. `apps/pos/test/keySwap.test.ts` guards it. Against the real server, with the app killed during swaps, two old tills unpaired after 2 and 3 kills; three fixed tills survived 68. Needs the next app version; not yet tried on a tablet.
- **Also fixed:** a rarer cause of the same message, problem 16.
- **Note:** Rare, but problem 1 makes it likelier, because a frozen till gets force-closed.

### 5. Menu and price updates silently stop
- **Example:** The Wi-Fi hangs for a moment at 10 am. At 11 you change milk from ₹30 to ₹32 in Admin, but the till keeps charging ₹30 until the app is restarted.
- **Why:** The till asked for updates, never got a reply, and has no "give up and try again" limit.
- **Where:** `apiGet`, `apiPut` and `apiPostPublic` (`apps/pos/services/api/client.ts`) passed no timeout, and React Native has none by default. The `running` flag then never cleared in `catalogueSync.ts:49`, `customerSync.ts:21` and `paymentMethodSync.ts:18` (all in `apps/pos/services/sync/`).
- **Fixed 25 Dec 2026:** every request now gives up after 15 seconds unless it asks for longer, so the next check a minute later works. Pairing gives up too, and says it can't reach the server. Sales upload keeps its own 60 seconds. `apps/pos/test/hungConnection.test.ts` guards it. Needs the next app version; not yet tried on a tablet.

### 6. Fake QR orders show on every till
- **Example:** A new shop opens the app and sees orders from "Table 4", "Table 7" and "Table 2". Tapping one opens an empty bill.
- **Why:** They are demo data from the design stage.
- **Where:** `MOCK_QR_ORDERS` in `apps/pos/features/billing/qrOrders.ts`, used in `usePosBills.ts`.
- **Fixed 25 Dec 2026:** the demo orders are deleted and a till starts with none, so no table buttons show. The QR design and logic stay for when real orders arrive. `apps/pos/test/newTill.test.ts` guards it. Not yet seen on a tablet.

---

## Smaller problems

| # | Done | Problem and example | Where | Fix | How sure |
|---|---|---|---|---|---|
| 7 | [ ] | **Slow menu.** Each tap takes about half a second with 1,500 items, and 1.4 seconds with 4,000. | `apps/pos/features/billing/MenuPanel.tsx:175` draws every item | Draw only what's on screen (a virtualised list) | Seen on a simulated slow device |
| 8 | [ ] | **USB printer forgotten.** Unplug it to clean the counter and it may need choosing again. | `ZenzooDevicesModule.kt:174`, `:354` remember it by device path | Remember vendor, product and serial number | Read in the code |
| 9 | [x] | **Wrong name.** Every till's menu says "Counter 1". | `apps/pos/components/SideMenu.tsx:112` | **Fixed 26 Dec 2026:** shows the tablet's real name and store. Needs the next app version; not yet seen on a tablet | Seen |
| 10 | [ ] | **Blank start.** If the fonts fail to load, the screen stays empty. Unlikely, since they come with the app. | `apps/pos/app/_layout.tsx:56`, `:69` ignore the font error | Carry on with the tablet's own font | Seen, by blocking the fonts |
| 11 | [ ] | **False "pair this till" screen** when the tablet briefly can't read its saved key at start-up. | `apps/pos/services/api/secureStorage.ts:13` treats a read error as "not paired" | Try again, and show the error | Read in the code |
| 12 | [ ] | **Wrong server address.** If it's left out of a build, every till says it can't reach the server. | `apps/pos/services/api/client.ts:17` falls back to `http://localhost:4000` | Stop the build when it's missing | Read in the code |
| 13 | [ ] | **A sale that never uploads, with no reason shown.** Happens with a broken emoji in a note, or a sale from a newer app than the server knows. | Server till-sale check; the till retries forever | Refuse it with a reason, so it shows as needing attention | Seen |
| 14 | [ ] | **Broken requests get "server unavailable"** (503) instead of "bad request" (400), so real faults are harder to spot. | `server/api/src/pos/` | Return 400 | Seen |
| 15 | [ ] | **Unencrypted connections are allowed**, and app updates without reinstalling look unfinished. | `apps/pos/app.json`: `usesCleartextTraffic` is on, and there is no `updates` address | Turn it off once the server has HTTPS; run `eas update:configure` | Read in the code |
| 16 | [x] | **A late message unpairs a till.** The app asks for a new key and is closed; it reopens and gets one; then the first request, held up on the network, reaches the server, which takes it for a stolen key. Rare: it happened once, on very bad test internet. | `rotate_pos_refresh_token` in `prisma/migrations/20261119000000_pos_device_auth` | **Fixed 25 Dec 2026** (approved): for 60 seconds after a swap the old key is refused but the till stays on; after that it still counts as stolen. Migration `20261228000000_till_key_grace` must run before the new server. Guarded by `qa/flows/m13-till-keys.mjs` | Seen, on old and new code |

---

## What held up

| Tried to break it with | Result |
|---|---|
| 1,027 sales on 4 tills with bad internet, and the app killed at random | None lost, doubled or wrong |
| 1,710 sales on 6 tills while the app, server and database were crashed | None lost, doubled or wrong |
| 32,000 random taps on 3 tills with bad internet | No errors, no blank screens, no repeated receipt numbers |
| 10 fast taps on Complete | One sale |
| Turning the screen during payment, changing pages with a bill open | Bill and payment kept |
| Pulling 4,000 items on bad internet while prices changed | Every item and price correct |
| 522 broken sales sent to the server | The server stayed up |
| 45,000 past sales on one till | Sales page opened in under 0.1 seconds on the test computer |

---

## Order to fix

1. **Quick, high impact:** 6 (demo orders), 3 (server jam), 5 (time limits), 4 (store the key first).
2. **Crash safety:** 2 (error screen, saved open bills, crash reporting).
3. **Printer:** 1, then test on the tablet. 8 fits here too.
4. **The rest:** 7 and 9 to 15.
5. **Keep it fixed:** add these tests to the project. The scripts used here were temporary and are not in the repo.
