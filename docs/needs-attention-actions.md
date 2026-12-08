# Needs attention: entries and actions

Every kind of entry that can reach the admin **Needs attention** page (`/sales/attention`), what it does today, and the action we decide on. Fill in **Proposed action** for each, then tick it when agreed.

Code: `apps/admin/features/sales/SaleAttention.tsx`, `FlagCard.tsx`, `flagWords.ts`; server `server/api/src/capabilities/sales/attention.ts`. Spec: [pos-step-e-logic.md](pos-step-e-logic.md).

---

## A. Flagged sales

Already saved: money and stock already count. The flag only says something was odd.

| # | Done | Entry | What it means | Action today | Proposed action |
|---|---|---|---|---|---|
| A1 | [x] | Price changed | Sold at the till's old price; the price has changed since. | Mark as checked (+ note) | Mark as checked only for now (note hidden, see P4). Later: keep a history of price changes so the server writes the reason on the flag itself. |
| A2 | [x] | Short stock | Sold more than the recorded stock had. | Mark as checked (+ note); also closes by itself when stock is received or counted | Keep as is: closes by itself; Mark as checked only hides the flag, the owed stock stays in C until settled (see P1, P2). |
| A3 | [x] | Item switched off | Sold after the item was turned off. | Mark as checked (+ note) | Keep as is: Mark as checked only; the sale stands and the item stays off. |
| A4 | [x] | Payment method switched off | Paid by a method, or its account, that was turned off. | Mark as checked (+ note) | Keep as is: Mark as checked only; the sale is saved, so its payment is never changed. |
| A5 | [ ] | Customer archived | The customer on the bill had been archived. | Mark as checked (+ note) | |
| A6 | [ ] | Customer not found | Customer missing; saved as walk-in. | Mark as checked (+ note) | |
| A7 | [ ] | Cashier no longer active | The cashier was deactivated. | Mark as checked (+ note) | |
| A8 | [ ] | Cashier not found | Cashier missing; saved under the owner. | Mark as checked (+ note) | |
| A9 | [ ] | Tablet clock wrong | Tablet time was off; saved with arrival time. | Mark as checked (+ note) | |
| A10 | [ ] | Receipt number used twice | Number already used; saved as e.g. `T1-000007-D1`. | Mark as checked (+ note) | |
| A11 | [ ] | Uploaded late | Reached the server more than 30 days after the sale. | Mark as checked (+ note) | |
| A12 | [ ] | Unit counted whole | A fraction (e.g. 1.5) sold of a whole-number item. | Mark as checked (+ note) | |

## B. Held sales

Happened on the till but couldn't be saved. No stock or money has moved.

| # | Done | Entry | What it means | Action today | Proposed action |
|---|---|---|---|---|---|
| B1 | [x] | Item not in this store | The item was deleted or not found. | Try again; Mark as settled (note required) | **Built 4 Dec 2026:** "Choose the item": pick an existing item of the store to stand in for the missing one, **or** "Create item" (pre-filled with the till's name and price), then Try again. Keep Try again and Mark as settled. |
| B2 | [x] | Payment method not in this store | The method isn't one of this store's methods. | Try again; Mark as settled (note required) | **Built 4 Dec 2026:** "Choose payment method": pick one of the store's active methods, then Try again. The money goes to that method's linked account, so no separate account choice. Keep Try again and Mark as settled. |
| B3 | [x] | Payment method has no usable account | The method's account can't be used by this store. | Try again; Mark as settled (note required) | **Built 4 Dec 2026:** same as B2: "Choose payment method", then Try again. |

Rules for B1–B3 (built 4 Dec 2026):
- The card marks each missing item "Not in this store" and each missing method "Can't be used in this store", with a picker under it. "Save with these" is enabled once every missing one has a choice.
- "Create item" (in the item picker, needs Stocks: edit) opens the usual new-product sheet with the till's name and price filled in; the new item is then chosen automatically.
- What was swapped for what is kept on the held sale (`held_sales.resolution_details`), with who and when. Not shown anywhere yet.
- A held sale was never saved, so choosing a stand-in isn't editing a sale.
- The till's original copy is kept unchanged; the swap is recorded with who and when.
- Only for held sales. Saved, flagged sales (A1–A12) are never changed.

## C. Stock still owed

| # | Done | Entry | What it means | Action today | Proposed action |
|---|---|---|---|---|---|
| C1 | [ ] | Owed stock line | A till sale sold more than the recorded stock (same event as A2, seen from the stock side). | None; closes by itself when stock is received, added or counted | |

---

## Page-level points to decide

| # | Done | Point | Proposed action |
|---|---|---|---|
| P1 | [ ] | Short stock shows twice (A2 and C1). | |
| P2 | [ ] | Short stock offers "Mark as checked" though it closes by itself. | |
| P3 | [ ] | No paging; each list stops at 200. | |
| P4 | [ ] | Flag notes were saved but never shown anywhere. "Add a note" is hidden for now (4 Dec 2026). | Decide where notes show (e.g. a Checks section on the sale page), then bring it back. Server still accepts a note. |
