# ZenZoo code sweep: findings

Tested on 13 Dec 2026 against the frozen code (HEAD `7af8fc0` plus 67 uncommitted files, fingerprint `76ddfdeeb05a`). I checked the fingerprint again at the end and it was unchanged. No product code was edited. Everything ran against a separate test database (`zenzoo_test`) through the real API on port 4100.

Employees, slots and bookings were left out (they are mock design only). Performance and security were also left out, apart from one check that one business can't see another's data.

## Summary

| | |
|---|---|
| Modules tested | 8 (pricing, setup, purchases and stock, returns and customers, till upload, money and reports, roles and stores, loopholes) |
| Automatic checks | 417 passed, 8 failed as bugs, 46 notes (plus every tie-out after each module) |
| Sales made | ~200 admin bills, ~45 till sales, ~50 returns, 6 cancels, plus purchases, expenses and transfers |
| Cross-module tie-outs | Stock = movements; account = every money event; customer balance = ledger; sale total = lines = payments. These were checked after every module, on one shared set of data, and all passed. |
| Bugs | **2 must fix**, **3 critical**, **6 fix later** (after a second, loophole-focused round, M8) |
| Decisions needed from you | 14 (one of them, the till's GST, could be a must-fix) |

The core money logic held up under mixed combinations: prices, discounts, GST, stock costs, returns, cancels, dues, till uploads and the reports. Every one of 80 random bills priced exactly to the rules, and the dashboard and GST report matched my own independent sums to the paisa.

How to re-run everything: `bash qa/run-all.sh`. It needs Docker and `bash qa/start-api.sh` running; it builds a fresh database, then runs M1 to M7.

---

## Must fix

### MF-1: A supplier can be paid more than the purchase is worth
- **Steps:**
  1. A purchase of ₹1,654 has ₹684.50 paid, so ₹999.50 is left.
  2. Record a payment of ₹1,500.
- **Expected:** refused, or at least a warning that it is more than what's due.
- **Actual:** accepted. ₹1,500 leaves QA Bank and the supplier's balance becomes −₹530.50. Nothing on the server or the payment screen checks it.
- **Why it matters:** one extra zero moves real money out of an account, and the books then say the supplier owes you.
- **Where:**
  - `server/api/src/capabilities/actions/createPurchasePayment.ts` (no "more than due" check)
  - `apps/admin/features/purchases/PaymentsModal.tsx`
- **Affects:** Purchases, Accounts, Dashboard ("owed to vendors" quietly hides the minus).
- **Evidence:** `results/m3-purchases-stock-run.txt` M3-P1u

### MF-2: An unpaid (pay-later) bill can be refunded in cash
- **Steps:**
  1. Sell ₹200 of notebooks with all ₹200 put on the customer's account (nothing paid).
  2. Return all of it and choose "Refund" in cash. This is the screen's default.
- **Expected:** no cash out. The return should cancel the debt, or refund only what was actually paid.
- **Actual:** ₹200 leaves the cash drawer and the customer **still owes ₹200**. The same happens on part-paid bills: the refund can exceed the money actually received.
- **Why it matters:** cash walks out for goods that were never paid for, through the normal return screen.
- **Where:**
  - `server/api/src/capabilities/sales/recordReturn.ts` (the refund ignores how the bill was paid)
  - `apps/admin/features/sales/SaleReturnSheet.tsx:65` (defaults to "Refund")
- **Evidence:** `results/m8-loopholes-run.txt` M8-L1

## Critical

| ID | What | Evidence |
|---|---|---|
| CR-1 | **No discount limit.** A cashier can sell anything at 100% off: a ₹0 bill and the stock is gone, with no approval. No discount permission exists on the server or in the POS screens. | M8-L7 |
| CR-2 | **No undo for money entries.** A customer payment, a supplier payment or a transfer can't be deleted or reversed. A ₹4,000 customer payment typed instead of ₹40 stays as ₹3,960 store credit for good, and the supplier overpayment in MF-1 can't be taken back either. | M8-L6 |
| CR-3 | **Settings › Categories shows fake product counts.** The "N products" numbers come from built-in sample data, not your products, and they decide whether a category may be deleted. Found by reading the screen code; not yet seen in a browser. | `apps/admin/features/settings/CategoriesSettings.tsx:55,266,360` |

## Fix later

| ID | What | Steps / evidence | Where |
|---|---|---|---|
| FL-1 | An item switched off in the Catalogue can still be sold at the admin POS if it is already on an open bill. The till upload, by contrast, flags it. | Switch Biscuit off in the Catalogue, then send a sale with Biscuit: it is saved. M2-S3 | `server/api/src/capabilities/sales/pricing.ts:192` checks the product and variant status, but not the catalogue switch |
| FL-2 | A supplier's GSTIN isn't checked. A wrong check digit (`33ABCDE1234F1Z9`) is saved. The store's GSTIN *is* checked. | M2-V1 | supplier create/edit |
| FL-3 | The same customer phone typed as `+91 98400 00201` creates a second customer. Only the exact same text is caught as a duplicate. | M2-K1b | customer create |
| FL-4 | Paying a Branch purchase from Main's cash drawer is rightly stopped, but the person sees "Something went wrong. Please try again." instead of the reason. | M3-P2f; the API log shows "account … belongs to another store" | `createPurchasePayment.ts` (the database's error isn't turned into a message) |
| FL-5 | A cashier can open the GST report, which shows the business's full monthly turnover and tax. It only requires "view sales". | M7 cashier row | `server/api/src/capabilities/reads/getGstReport.ts` (`sales:view`) |
| FL-6 | Baseline: the till app doesn't pass the type check (`TokensThemeProvider` "cannot be used as a JSX component", `packages/ui-native/src/ThemeProvider/ThemeProvider.tsx:14`), and the pricing package has a lint error (`packages/pricing/src/storeDetails.ts:37`, control character in a regex). Unit tests pass. The type check stopped at the till app, so I don't know whether the admin app passes. | `results/baseline.txt` | as listed |

## Decisions needed from you

| ID | Question | What I saw |
|---|---|---|
| Q-1 (**could be Must fix**) | Will any GST-registered shop bill on the till? | The till charges **no GST**. Rice 1 kg is ₹60 on the till but ₹63 at the admin POS, and till sales add no tax to the GST report (they appear only on a "Till sales (no GST recorded)" line). If GST shops use the till, they under-collect GST. M5-U1e, M6-G8 |
| Q-2 | Should cancelling an order that already has an advance paid be allowed? | Allowed. The ₹200 advance stays spent and the supplier now "owes you ₹200", but nothing shows or settles that. M3-P3a |
| Q-3 | Should purchase discounts lower the stock cost? | Stock cost is the line's unit cost only. Line discounts, the bill adjustment and purchase tax don't reach the cost of goods, so profit on goods bought at a discount is understated. M3-P1p |
| Q-4 | Should a GSTIN from another state be accepted on a store? | A Tamil Nadu GSTIN (33…) is accepted on the Karnataka store. M2-G4 |
| Q-5 | Should an old sale show the product's name *as sold*? | After renaming Notebook to "Notebook Long", old sales show the new name. Prices, tax and address stay as sold. M2-F9f |
| Q-6 | Should the dashboard show shared accounts? | A store's dashboard lists only its own cash drawer. "Main account", where all Card/UPI/Bank money lands, and other shared accounts appear nowhere on it. M6-D4 |
| Q-7 | Should "Customers owe" be per store? | It adds up customers of every store. M6-D8 |
| Q-8 | Should admin sales made while GST was switched off appear in the GST report? | They are left out completely. M6-G7b |
| Q-9 | Should a cashier be able to put bills on a customer's account (pay later) and take their due payments? | Both are allowed today. M7-C4/C5 |
| Q-10 | Should checking off a "price changed" till flag need a note? | It doesn't. M5-A4 |
| Q-11 | Should revoking a till warn if it still has unsent sales? | A revoked till's unsent sales can't upload until it is paired again. M5-B4 |
| Q-12 | Can store credit be turned into cash? | Yes, today: buy with store credit, then return the item for a cash refund. M8-L2 |
| Q-13 | Purchase returns: ship or hide? | The Return button on a purchase opens a full form but saves nothing ("Not saved yet"). Stock and the supplier balance don't change. |
| Q-14 | Should someone who owes money, or is owed money, be archivable? | A customer who owes ₹80 can be archived and then drops out of the customer list; the same goes for a supplier you still owe. M8-L5 |

**Observations from setup** (confirmed while testing; your call whether they matter for launch):
- **O1:** a person can't be limited to certain stores. Manager and cashier both sold in Branch (M7-S1/S2).
- **O2:** a new business gets only an Owner role. You said you ship with Owner and Manager.
- **O3:** Card, UPI and Bank for every store land in one shared Main account (ties in with Q-6).
- **O4:** a product must be added to the Catalogue before it can be sold. This is by design and is in the business flows.
- **O5:** scanning a printed batch barcode at the POS finds nothing; scanning matches the variant SKU only.

## Not an issue (checked; works as intended)

- A refund through a method whose account has no money is refused. This is the "accounts never go below zero" rule; move money in first.
- Pay later is refused while the customer still holds store credit. The message tells you to use the credit first.
- A discount over 100% is refused (400) rather than capped. Line discounts larger than the line are capped.
- On a saved sale line, `discount_amount` = the line's own discount plus its share of the bill discount. My first check assumed own-only; the code is consistent.
- A till sale that sold more than was in stock: the units that really came off the shelf can be returned straight away. The units still owed can't be returned until that stock is recorded.
- Creating a user without a name through the API gives a generic error. The screen always sends a name.
- Each bill row in the GST report also carries an unused tax figure in paise. The screen and CSV use the CGST/SGST columns, which are correct.
- A cash sale can't be cancelled after the drawer's cash was banked, because the drawer would go below zero. The message says to move money back first. M8-L4
- An account with money can be switched off, but the money stays on the books and can still be moved out. M8-L5b
- Returns still work after the item has been switched off. A paid expense can't be moved to an account without enough money. A cashier can't set stock with a "count". M8

## Needs a human test (I couldn't be sure from code and API alone)

Your admin dev server runs from the same folder on port 3000. Starting a second copy against the test database could have broken yours, so I did not drive the screens. Everything here is checked at the API and database level; these need eyes and hands:

1. **Screens show the same numbers the API gives:** dashboard cards, GST report page and CSV download, sale detail with returns, Needs attention (flags, held, owed).
2. **Printed bills and labels:** layout, GSTIN, address and the tax table on admin bills; the till receipt; batch labels.
3. **The till tablet itself:**
   - offline selling and the upload queue after Wi-Fi drops
   - PIN sign-in and lockout
   - what the cashier sees when a sale is held or rejected
   - pairing with a code on the LAN
4. **Barcode scanner hardware** on both POS layouts and the till (see O5).
5. **Double-clicks and slow networks** on Save sale, Return and Pay. The server copes (same sale or return sent twice is saved once), but the screens should show it clearly.
6. **The admin day boundary:** a sale just after midnight India time lands on the right day in the dashboard. The API is correct; the date pickers need checking.

## Coverage and gaps

| Module | Checks | What was covered |
|---|---|---|
| M1 Pricing and GST | 42 | 80 random bills (up to 5 lines, line and bill discounts, kg quantities, GST included / on top / 0%), each line compared with an independent calculator; 66 saved with 6 payment mixes; 13 edge cases (₹0 bill, caps, refusals, double save, 0.001 kg, wrong total) |
| M2 Setup and catalogue | 41 | Store GST validation, changing price/GST/address/name after a sale, what can and can't be sold, payment methods and accounts on/off, in-use deletes, customers, suppliers, suspended store |
| M3 Purchases and stock | 46 | Draft to order to 2 part deliveries, one-step purchase, part payments from 2 accounts, cancel rules, hand add/remove/count, oldest-batch-first with the right cost |
| M4 Returns and customers | 113 | 45 returns over 15 sales (cash, UPI, store credit, none, part amount), returns adding up exactly, cancel reversing split and pay-later bills, dues, keep-extra-as-credit, credit not overspendable even by two sales at once |
| M5 Till upload | 57 | Day batch, repeat and simultaneous upload, 8 flag kinds, owed stock filled / counted / cancelled, held sales retried with stand-ins or settled, 9 kinds of bad sale rejected, Branch till isolated |
| M6 Money and reports | 39 | Expenses paid / pending / pay / edit / back-to-pending / delete, transfers (including two at once), ledger, dashboard vs independent sums, GST report vs sale lines |
| M8 Loopholes | 13 | Unpaid bills refunded, store credit to cash, cancel after banking, hiding balances, typos with no undo, cashier discounts, changes after a sale, stock counts by role |
| M7 Roles and stores | 72 | 16 actions × 3 roles, refunds and cancels by role, a switched-off user locked out at once, Main/Branch mixes refused, a second business fully isolated |

**Not covered:**
- Employees, slots and bookings (mock design only).
- Performance and load.
- Security beyond the business-isolation and role checks.
- The till app's on-device code (only what reaches the server).
- Online orders.
- Screen layouts (see the human list).

## Files

- `qa/run-all.sh`: a fresh database plus every module.
- `qa/flows/*.mjs`: the test scripts.
- `qa/results/*-run.txt`: each module's full output.
- `qa/results/findings-log.md`: the running log.
- `qa/business-flows.md`: the flows these tests follow.
