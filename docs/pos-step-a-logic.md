# Step A logic: save and print a sale on the till

Status: **built 30 Nov 2026, not yet tried on a tablet.** Covers chunks 1, 2, 4 and 5 of [pos-sales-chunks.md](pos-sales-chunks.md). Code facts checked 30 Nov 2026.

**Result of step A:** tapping Complete stores the real sale on the tablet and prints a real receipt. Nothing is uploaded yet, so admin stock and reports don't change until step C. Don't use it for real trading before then: uninstalling the app would lose the sales.

Already decided: save on the till first, upload later. The server will keep and flag the till's price, and accept and flag zero stock. No pay later while offline.

---

## 1. Split payment

**Story:** the bill is ₹216. The customer gives ₹116 by UPI, then a ₹200 note for the ₹100 left. Asha must see ₹100 change.

**Problem now:** in a split, the one cash box means both "amount from cash" and "cash received". Typing 200 rewrites the UPI amount and shows no change.

**Logic:**

1. Every split line has an **Amount** box: how much of the bill this method pays.
2. A cash line also has the **Cash received** box and note buttons, the same as a single payment.
3. Typing an Amount still fills the other line (two lines), or the last line takes the rest (three or more).
4. Typing Cash received never changes any Amount.
5. Change = cash received - that line's amount. Blank means the exact amount.
6. Changing an Amount clears the Cash received of every line whose amount changed.
7. Amount boxes take at most 2 decimals.

**Complete stays off while:** a line has no method, an amount is 0, cash received is less than its amount, or the amounts don't add up to the bill exactly.

**Bill of ₹0:** no payment is needed and none is saved.

**Pay later:** hidden until online credit is built (chunk 12).

---

## 2. What one sale contains

All money is whole paise. The record is a snapshot: later changes to names, prices, customers or methods never alter it.

| Field | Meaning |
|---|---|
| `version` | `1`. The server uses it to read sales queued by an older app. |
| `id` | Unique ID made on the till. |
| `storeId`, `deviceId` | From the pairing, so a sale can never upload as another store's. |
| `receiptNumber` | Section 3. |
| `soldAt` | Tablet time, in UTC. |
| `cashier` | `membershipId` and `name` of the signed-in person. |
| `customer` | `id` and `name`, or `null` for walk-in. |
| `lines[]` | `itemId`, `variantId`, `name`, `quantity`, `unitPrice`, `gross`, `billShare`, `net`, `note`. |
| `billDiscount` | `type`, `value` as applied, `amount` in paise, or `null`. |
| `subtotal`, `total` | From the shared pricing package. |
| `payments[]` | `methodId`, `code`, `name`, `amount`, and `tendered` for cash. |
| `change` | Total change given. |

**Rules:**

- A percentage typed above 100 is stored as 100, because the server refuses more.
- A huge rupee discount is stored as typed; `amount` holds what was really taken off.
- `amount` of all payments adds up to `total`. `tendered` is never counted as sales money.
- Methods are saved by ID. `name` is only for the receipt.

**Example** (10% off, split payment):

```json
{
  "version": 1,
  "id": "6f1c2a8e-4b0d-4f3a-9c55-2b7e1d90a4c1",
  "storeId": "<store>", "deviceId": "<till>",
  "receiptNumber": "T3-000042",
  "soldAt": "2026-11-30T11:12:05.000Z",
  "cashier": { "membershipId": "<member>", "name": "Asha" },
  "customer": null,
  "lines": [
    { "itemId": "<coffee>", "variantId": "<regular>", "name": "Filter Coffee", "quantity": 2,
      "unitPrice": 6000, "gross": 12000, "billShare": 1200, "net": 10800, "note": "" },
    { "itemId": "<dosa>", "variantId": "<plain>", "name": "Masala Dosa", "quantity": 1,
      "unitPrice": 12000, "gross": 12000, "billShare": 1200, "net": 10800, "note": "" }
  ],
  "billDiscount": { "type": "percent", "value": 10, "amount": 2400 },
  "subtotal": 24000, "total": 21600,
  "payments": [
    { "methodId": "<upi>", "code": "UPI", "name": "UPI", "amount": 11600 },
    { "methodId": "<cash>", "code": "CASH", "name": "Cash", "amount": 10000, "tendered": 20000 }
  ],
  "change": 10000
}
```

---

## 3. Receipt numbers

**Story:** the tablet is wiped and paired again. Its counter starts at 1, yet no old number may repeat.

**Format:** `T3-000042` (till prefix, then six digits).

**Logic:**

1. **The server gives the prefix.** Each successful pairing gets the next one in that store: T1, T2, T3.
2. A retry of the same pairing (lost reply) keeps the same prefix. The database changes it only when the device's `paired_at` changes, which a retry doesn't do.
3. Tills already paired are given a prefix by the database migration.
4. The till receives it in the **PIN sign-in reply** and saves it. No re-pairing is needed.
5. The till counts up itself, one counter per prefix, using the existing `receipt_counter` table.
6. The number is taken **inside the save step**. A failed save uses no number.
7. With no prefix saved, Complete is off: "Sign in again to get receipt numbers."

Admin sales keep prefix `A`. The database already refuses a repeated number within a store.

---

## 4. Saving on the till

**New table** (a new migration step; old steps are never edited):

`local_sales`: `id` (primary key), `receipt_number` (unique), `sold_at`, `total_paise`, `status` (`waiting`, `uploaded`, `needs_review`), `payload`.

`local_sales` is the history. `outbox` stays the upload queue and its rows are removed after upload.

**One transaction, through the write queue:**

1. Look for `id` in `local_sales`. If found, return that sale and change nothing.
2. Take the next receipt number.
3. Build the sale record with that number.
4. Insert into `local_sales` with status `waiting`.
5. Insert into `outbox`.

All five happen, or none.

Nothing in step A deletes history. Pairing changes, sign-out and a till being switched off never touch `local_sales`, `outbox` or the counter.

---

## 5. Completing and printing

**Order after the tap:**

1. **Check:** payment complete, no flagged lines, 1 to 200 lines, a signed-in cashier, a receipt prefix.
2. **Lock:** Complete shows loading; Close and the back button are ignored.
3. **Make the ID** if this payment screen has none yet. A second try reuses it.
4. **Snapshot** the bill and payment.
5. **Save** (section 4).
6. **If the save reports an error,** look the ID up. Found means it was saved: continue. Not found: show "The sale was not saved. Try again." and keep everything as typed.
7. **Show "Sale complete"** with paid, change and the receipt.
8. **Print** if auto-print is on.
9. **Leaving that screen** by any route removes the bill.

**Receipt:** built only from the saved sale, so its number, time, prices and names match the record. The mock number generator is removed from billing.

**Cashier session:** the sign-in token lasts 12 hours. Selling needs only the remembered cashier, kept until sign-out or the app closes, so an expired token doesn't stop an offline till.

---

## 6. What can go wrong

| Case | What happens |
|---|---|
| Double tap on Complete | The button is locked; the same ID can't save twice. |
| App closes before the save finishes | Nothing saved, no number used, nothing printed. |
| App closes after saving, before printing | The sale is safe. It can't be reprinted until the history screen (step D). |
| App closes on "Sale complete" | The sale is safe. Open bills are lost anyway today. |
| Storage full or database error | Message shown, payment screen stays, nothing printed. |
| Printer off or not set up | Sale stays complete; the cashier can print again from the same screen. |
| Price or availability changes before the tap | Complete is off until the bill is checked (already built). |
| Price changes during the save | The sale keeps what the cashier saw. |
| Method or customer removed before the tap | The choice is cleared (already built). |
| Method or customer removed during the save | The sale keeps the snapshot. |
| More than 200 lines | "Split this into two bills." |
| QR order bill | Saved like any sale; the order leaves the list with the bill. |
| Tablet clock wrong | Saved with tablet time; the server will flag it. |
| No internet | Makes no difference in step A. |

---

## 7. Tests that prove it

1. ₹216 bill, UPI 116, cash 100, received 200: change 100, UPI unchanged.
2. Three-way split adds up exactly; under or over keeps Complete off.
3. The sale builder reproduces the example above to the paisa.
4. 550% is stored as 100%; a ₹0 bill has no payments.
5. Saving the same ID twice gives one history row, one outbox row, one number.
6. A forced failure in the middle leaves no rows and the counter unchanged.
7. Numbers rise by one; a new prefix starts at 000001.
8. Server: new pairing gets a new prefix, a retried pairing keeps it, two tills never share one.
9. On the tablet: sale with a printer, without one, and in flight mode.

---

## 8. Files

| Area | Change |
|---|---|
| Database | Migration: prefix on `pos_devices`, per-store prefix counter, backfill. |
| Server | PIN sign-in reply includes the prefix. Admin may show it later. |
| Till storage | New migration step; sale saving in `services/local-db`. |
| Till logic | New pure sale builder; `usePayment.ts` split rules; keep the signed-in cashier. |
| Till screens | `PaymentLineCard.tsx`, `PaymentDialog.tsx`, receipt built from the saved sale. |

## Not in step A

Uploading (steps B and C), history and reprint screens (D), keeping open bills after a restart, pay later online (chunk 12), signing in offline (chunk 13), custom-priced and weighed items.

---

## Answers (accepted 30 Nov 2026)

| # | Decision |
|---|---|
| 1 | Pay later is hidden, even when online, until chunk 12 is built. |
| 2 | Receipt numbers look like `T3-000042`. |
| 3 | A till keeps selling after the 12-hour sign-in expires, until sign-out or app close. |
