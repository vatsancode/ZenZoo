# POS MVP checklist

Status as of 4 Dec 2026. The order of work to finish the native POS (apps/pos) for the MVP. Work one item at a time: write its logic, answer its questions, then build and test, as was done for steps A to E.

**Read first:** [pos-sales-chunks.md](pos-sales-chunks.md), the step logic files ([A](pos-step-a-logic.md), [B](pos-step-b-logic.md), [C](pos-step-c-logic.md), [D](pos-step-d-logic.md), [E](pos-step-e-logic.md)) and [offline-pos-plan.md](offline-pos-plan.md).

---

## Done

- [x] Pairing, owner PIN sign-in, receipt prefix per pairing
- [x] Catalogue, customers and payment methods pulled to the till
- [x] Billing: variants, price-change flags, whole-number discounts, split payment with change
- [x] **A** Save a sale on the till and print from the saved copy
- [x] **B** Server accepts till sales (flags, held sales, short stock)
- [x] **C** Background uploader with waiting / needs-attention status
- [x] **D** Till Sales screen on real data, reprint, 90-day keep
- [x] **E** Admin "Needs attention" page for flags, held sales and owed stock

## Before starting

- [ ] Commit and push step E (built 4 Dec, uncommitted).
- [ ] Test steps A to E on the tablet and admin; note anything to fix.

---

## Mandatory for the MVP, in order

### 1. Installable app build
**Why first:** real printing needs native code, which Expo Go can't run. Shops also need an app they can install and update.
- [x] Build set-up (`eas.json`: development, preview, production APKs; package `com.zenzoo.pos`; version 0.1.0). Built 4 Dec.
- [x] How updates reach the tablets (Expo Updates channels; see [pos-app-install-guide.md](pos-app-install-guide.md)).
- [x] Till database step 7 (variant SKU) written to run on an existing install.
- [ ] **You:** Expo account, `eas init`, first development build, install on the tablet/phone (guide sections 1–2).
- [ ] App icon and splash image (none yet; Expo's default is used).
- [ ] Check on the tablet: an install with unsent sales updates and still uploads them.

**Decided:** shared APK now, Play Store later; Android only.

### 2. GST on bills
**Status (11 Dec 2026):** done for admin billing (store switch, rate per variant, bill sums, sale records, sale page, returns, profit, monthly GST report), built and not committed. The till parts (rates on the till, till bill, receipt) are parked until a client asks; see [gst-chunks.md](gst-chunks.md).
**Why now:** it changes the sale record, the receipt, the server and the day close, so do it before them. Do it before real trading, so old and new sales don't differ.
- [ ] Store setting in admin: GST on or off, with the store's GSTIN.
- [ ] A GST rate on each sellable item (and on made-to-order items), set in admin.
- [ ] Rates reach the till with the catalogue.
- [ ] Bill calculation in the shared pricing package: tax per line, prices tax-inclusive or tax-exclusive, CGST and SGST split, rounding.
- [ ] Sale record carries the tax per line (a new sale version, so older queued sales still upload).
- [ ] Server re-checks the tax and stores it (`tax_amount` columns already exist).
- [ ] Receipt shows GSTIN, tax breakdown and "Tax invoice" when GST is on.
- [ ] Admin sales and reports show tax.

**Decide:** prices including or excluding GST; intra-state only (CGST + SGST) or also IGST; HSN codes needed; how discounts reduce taxable value; rounding rules.

### 3. Real printing and receipt header
- [x] Printer connection: Wi-Fi, Bluetooth and USB in the app's own native module (built 4 Dec; tested against a pretend printer, not yet on real hardware).
- [x] Printer settings saved on the tablet.
- [x] Barcode scanning: keyboard-mode scanners and the camera, matched by variant SKU.
- [ ] **You:** print from a real Bluetooth printer with your phone; report anything odd.
- [ ] Receipt header from admin: store name, address, phone, footer, GSTIN; pulled to the till and kept for offline use.
- [ ] Test print on 58 mm and 80 mm paper; cut command; reprint.
- [ ] What the cashier sees when the printer is off or out of paper.

**Decide:** which printer models to support first; whether the logo prints.

### 4. Keeping open bills after a restart (chunk 6)
- [x] Open bills saved on the tablet as they change and restored on start (26 Dec 2026).
- [x] Prices re-checked on restore (the price-change rule: never keep the old price).
- [x] Removed when paid or voided; QR bills too.
- [x] A bill can be named, such as "Table 4".

**Decided:** bills survive sign-out.

### 5. Signing in offline (chunk 13)
**Built 25 Dec 2026**, with the 24-hour warning and 72-hour stop: [pos-step-f-logic.md](pos-step-f-logic.md).
- [x] The owner's PIN check works with no connection after one online sign-in.
- [x] Wrong-PIN lockout offline.
- [x] A changed or removed PIN reaches the till when it's next online.
- [x] Fix while there: parallel requests getting past the server's PIN lockout.
- [ ] **You:** try it on the tablet (section 7 of the logic file).

**Decided:** an offline sign-in is trusted for 72 hours.

### 6. Day close
- [ ] On the till: close the day or shift, count the cash, see expected cash (cash received minus change, from the Sales totals), record the difference.
- [ ] Day close uploads like a sale; admin sees each close and any difference.
- [ ] Day close report printed.

**Decide:** per shift or per day; opening float; who can close; what happens to sales after a close.

---

## Later (not MVP)

- Server hosted online with HTTPS and backups (planned separately).
- Unsent-sale warnings (rest of chunk 14; the offline time limit is done): research first.
- A PIN for each staff member, switching cashier, auto-lock.
- Returns and cancellations on the till (chunk 16); pay later and store credit (chunk 12); held payment for the next bill.
- Adding a customer at the till; custom-priced and weighed items; QR table orders; switching variants on or off from the till.
