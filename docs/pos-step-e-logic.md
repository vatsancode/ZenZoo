# Step E logic: admin sees till sales that need attention

Status: **approved and built 4 Dec 2026.** This is the scope of the feature. Covers chunk 15 of [pos-sales-chunks.md](pos-sales-chunks.md). Code facts checked 4 Dec 2026. What the server stores is in [pos-step-b-logic.md](pos-step-b-logic.md).

**Result of step E:** a manager can see, in admin, every till sale the server flagged or held and every unit of stock still owed, and can deal with each one.

**Today:** the server has been recording flags, held sales and stock owed since step B, but nothing shows them. Admin's Sales list doesn't even say which sales came from a till.

---

## 1. Where it shows

**Story:** Meera, the manager, opens admin in the morning. The Sales page says "3 need attention". She opens the list, reads each one in plain words, and deals with it.

| Place | What appears |
|---|---|
| **Sales page** | A **Needs attention** button with the count, next to the filters. Hidden when the count is 0. |
| **Sales list rows** | A small **Till** label on till sales, and a warning mark on any with an open flag. |
| **Sale page** | A **Needs attention** card listing its open flags, each with **Mark as checked**. The till and the printed receipt number are shown too. |
| **Needs attention page** | Three sections: flagged sales, held sales, stock still owed. Only for the stores the person can access. |

---

## 2. Flagged sales

A flagged sale is a real, completed sale. Its money, stock and reports already count. The flag only says something was odd.

| Flag | Shown as | What the manager does |
|---|---|---|
| `price_changed` | "Sold at ₹45, the price is now ₹50." | Checks; nothing to fix. |
| `stock_short` | "Sold 3, the system had 2. 1 is owed." | Nothing: it **closes by itself** when stock is recorded or counted. |
| `item_unavailable` | "Sold after the item was switched off." | Checks. |
| `method_off` | "Paid by UPI after UPI was switched off." | Checks which account the money went to. |
| `customer_archived` / `customer_missing` | "Customer archived" / "Customer not found; saved as walk-in". | Checks. |
| `cashier_inactive` / `cashier_missing` | "Cashier no longer active" / "saved under the owner". | Checks. |
| `clock_wrong` | "The tablet's clock said 5 Dec; saved as 2 Dec." | Fixes the tablet's clock. |
| `duplicate_number` | "Printed as T1-000007; saved as T1-000007-D1." | Checks the two receipts. |
| `old_sale` | "Reached the server 40 days after it was made." | Checks. |
| `quantity_unit` | "1.5 sold of an item counted in whole numbers." | Checks the unit. |

**Mark as checked:** the flag is closed, with who and when, and an optional note. The sale itself never changes: a completed sale can't be edited, and a return or cancellation is still done the usual way.

A flag on a sale later cancelled stays listed, marked "Cancelled", until checked.

---

## 3. Held sales

A held sale happened, but the server couldn't save it as a sale (an item or payment method it doesn't have). It moves no stock or money.

The page shows everything the till sent: till, time, receipt number, items, payments and the reason.

| Action | What happens |
|---|---|
| **Try again** | Runs the same checks as an upload. Use after fixing the cause, for example restoring an archived payment method's account. If it saves, it becomes a normal sale (with any flags) and leaves this list. If not, the new reason is shown. |
| **Mark as settled** | For a sale handled another way, for example entered by hand. Needs a note. Closed with who and when; no stock or money moves. |

A held sale is never deleted.

**Added 4 Dec 2026** ([needs-attention-actions.md](needs-attention-actions.md), B1–B3): before trying again, a missing item can be swapped for one of the store's items (or a new one created from the card), and a missing payment method for one of the store's active methods; the money goes to that method's account. Only the copy that is tried carries the swap; the till's copy is kept, and the swap is saved in `held_sales.resolution_details` with who and when.

---

## 4. Stock still owed

Each open shortfall: item, sale, receipt number, how many are owed and since when.

- It closes by itself when stock is received, added or counted (step B).
- The item's stock page shows "Owed to till sales: 1" beside its stock, so whoever records a delivery can see it.

---

## 5. Who can do what

| Permission | Can |
|---|---|
| Sales: view | See the page, counts and flags. |
| Sales: edit | Mark as checked, try again, mark as settled. |

Everything is limited to the stores the person can access, and to their own business.

---

## 6. Server changes

| Change | Why |
|---|---|
| `sale_flags`, `held_sales`: who resolved, note | Section 2 and 3. |
| `stock_short` flag closes when the sale's shortfalls are all closed | Section 2. |
| Reads: the attention list and count, per store | Section 1. |
| Actions: mark checked, try again, mark settled | Sections 2 and 3. |
| Sale data: source, till name, printed number, open flags | Sales list and sale page. |

---

## 7. Awkward cases

| Case | What happens |
|---|---|
| Two managers mark the same flag | The second sees it already checked; nothing breaks. |
| Try again while the till sends it again | One of them saves it; the other answers "already saved". |
| Try again on a sale saved meanwhile | The held sale is closed as saved. |
| A store switched off | Its items still show; actions still work. |
| Someone with view only | Sees the list; the buttons are hidden and the server refuses them. |
| Very many flags | Paged, newest first. |

---

## 8. Tests that prove it

1. Each flag kind shows the right words and closes with who, when and note.
2. `stock_short` closes by itself on a delivery and on a count.
3. Try again: succeeds after the cause is fixed; shows the new reason if not; safe at the same time as an upload.
4. Settled needs a note; nothing moves.
5. Counts and lists respect store access and business.
6. View-only person: refused on every action.
7. Admin sales list and sale page show till sales and flags.

---

## 9. Files

| Area | Change |
|---|---|
| Database | One migration: resolve columns. |
| Server | Reads and actions under `capabilities/sales`, routes in `app.ts`, the auto-close in `stock.ts`. |
| Admin | New `sales/attention` page; Sales list and sale page additions; owed figure on the stock page. |
| Till | No change. |

## Not in step E

Editing a completed sale, telling the till a held sale was settled, returns and cancellations on the till (chunk 16), offline limits (chunk 14).

---

## Answers (accepted 4 Dec 2026)

1. Flags are only marked as checked; a sale is never edited.
2. Held sales get Try again and Mark as settled (with a note), nothing more.
3. Seeing needs Sales: view; acting needs Sales: edit.
4. The short-stock flag closes by itself once the stock is settled.

## Settled while building

| Point | What the code does |
|---|---|
| Button count | Sales with open flags, held sales and owed lines added together. |
| Note | Optional when checking a flag (up to 500 characters); required, also by the database, when settling a held sale. |
| Try again | Runs exactly the upload checks for the till that made the sale; a sale held again keeps the till's copy and gets the new reason. |
| Short-stock flag | Closes with no person when nothing on the sale is owed: filled, counted, or the sale cancelled. |
| A store that is switched off | Its list and actions still work. |
