# Step B logic: the server accepts till sales

Status: **approved and built 1 Dec 2026.** This is the scope of the feature. Covers chunks 7, 8 and 9 of [pos-sales-chunks.md](pos-sales-chunks.md). Code facts checked 1 Dec 2026. The sale being received is described in [pos-step-a-logic.md](pos-step-a-logic.md).

**Result of step B:** the server can receive saved till sales and put them into stock, accounts and the admin Sales list. The till doesn't send anything yet; that is step C.

**The rule behind it:** the customer has paid and left. A true sale is never refused for being out of date. It is saved, and anything odd is **flagged**. A true sale that can't be stored properly is **held** on the server for the team. A sale is refused only when it can't be trusted.

Already decided: keep and flag the till's price; accept and flag zero stock.

---

## 1. The request

**Story:** the internet returns and Asha's till has 12 sales waiting. It sends them together.

`POST /pos/sales/batch` with `{ "sales": [ ...up to 20 sale records, oldest first ] }`

| Rule | Logic |
|---|---|
| Who may send | The paired till's device token. **No PIN session**, so an expired sign-in or a restarted app can still upload. |
| Size | At most 20 sales and 1 MB. Today every request is limited to about 100 KB, so this route gets its own limit, applied after the till is checked. |
| Speed limit | 60 requests a minute per till. |
| One sale, one transaction | A bad sale never undoes a good one. Sales are saved one after another. |
| Time allowed | 30 seconds per sale. The default of 5 seconds is too short for a long bill. |

**Reply:** `200` with one result per sale, in the same order.

| Result | Meaning | What the till will do (step C) |
|---|---|---|
| `saved` | Stored now, with any flags | Mark uploaded |
| `already_saved` | Stored earlier | Mark uploaded |
| `held` | A full copy is kept on the server, waiting for the team | Mark "needs attention"; don't send again |
| `rejected` | Will never be accepted; has a reason | Keep it, mark "needs attention" |
| `retry` | Temporary problem | Send again later |

The whole request fails only for: unpaired or switched-off till (401), too large (413), too many requests (429) or an unreadable body (400).

---

## 2. One sale, step by step

1. **Version.** Newer than the server knows: `retry`, so it goes through after the server is updated.
2. **Already here?** Look up the sale ID. Same **printed** receipt number and total: `already_saved`, change nothing. Different: `rejected`. This holds even if admin has cancelled it since. If the ID is on the held list, answer `held`.
3. **Shape.** Every field present, 1 to 200 lines, IDs valid.
4. **Belongs here.** `storeId` matches the till's store, and `deviceId` is a till of that store. An old till record of the same store is fine, so sales survive pairing again.
5. **Cashier.** The membership exists in this business and has a user, and the sale is recorded against that person. If not, it is recorded under the owner and flagged.
6. **Receipt number.** Looks like `T3-000042`, with a till number the store has really given out. If another sale already has it, this one is still saved, as `T3-000042-D1` (then `-D2`), and flagged.
7. **Arithmetic.** The server recalculates with the same shared pricing code, using the **till's** unit prices and discount. Every line, the discount and the total must match to the paisa. A percentage is at most 100.
8. **Payments.** Each above zero, together exactly the total, cash received not below its amount. A ₹0 sale has none.
9. **Customer.** If not found in this business, the sale is saved as walk-in and flagged.
10. **Items and methods.** Each must exist, and be one this store may use. If not, the sale is **held** (section 4).
11. **Flags** are worked out (section 3).
12. **Save:** sale as draft, lines, stock (section 5), payments, flags, then complete with the receipt number from check 6.

---

## 3. Flag, hold or reject

| Situation | Outcome | Flag |
|---|---|---|
| Price differs from today's | Accept, **till's price** | `price_changed` (both prices) |
| Not enough stock | Accept | `stock_short` (how many) |
| Item or variant switched off, archived or taken off the catalogue | Accept | `item_unavailable` |
| Payment method switched off | Accept, into the account it is linked to now | `method_off` |
| Payment account switched off | Accept | `method_off` |
| Customer archived | Accept | `customer_archived` |
| Cashier no longer active | Accept | `cashier_inactive` |
| Sale time over an hour in the future | Accept, dated when it arrived | `clock_wrong` (till's time kept) |
| Receipt number used by a different sale | Accept, saved with `-D1` added | `duplicate_number` (printed number kept) |
| Sale older than 30 days | Accept, till's date | `old_sale` |
| Quantity has decimals but the unit is now whole-only | Accept | `quantity_unit` |
| Customer not found | Accept as walk-in | `customer_missing` (till's name kept) |
| Cashier not found | Accept under the owner | `cashier_missing` (till's name kept) |
| Item or variant not found in this store | **Held** | |
| Payment method not found or not this store's | **Held** | |
| Totals or payments don't add up | **Reject** | |
| Another store's sale | **Reject** (the till keeps it) | |
| Pay later or store credit | **Reject** (the till doesn't offer them) | |
| Database down, timeout, unknown error | `retry` | |

---

## 4. Held sales

**Story:** a database is restored from a backup, and a till sends a sale for an item that is no longer in it. The money was taken, so the sale must not vanish.

This should be rare: the app switches off or archives items, methods, customers and cashiers, and never deletes them. A missing one points to a bug, tampering or a restored database.

1. The server stores the **whole sale as sent** in a new `held_sales` table, with the till, the reason and the time.
2. It changes **no** stock, account or report.
3. It answers `held`. The same ID sent again answers `held`, and is stored only once.
4. The till keeps its copy and marks it "needs attention".
5. Resolving a held sale belongs to the admin screen (chunk 15). Until then it can be read only in the database.

---

## 5. Stock when the shelf says zero

**Story:** the server thinks there are 2 chess boards. Asha sold 3 while offline.

**Problem now:** the database insists that every sold unit comes out of a stock batch, and stock can't go below zero.

**Logic:**

1. Take what exists, oldest batch first: 2.
2. Record the missing 1 as a **shortfall** against that sale line (new table `sale_item_shortfalls`).
3. The database's completion check becomes: batches **plus shortfall** equal the quantity. Only for till sales.
4. Stock never shows below zero. The shortfall is the record of what is owed.

**When stock is recorded that wasn't in the system** (purchase received, opening stock, or a correction that adds units):

1. Open shortfalls of that variant are filled first, oldest sale first.
2. The sale line then gets its batches and its real cost.
3. Example: 10 chess boards are received with 1 short. Stock shows 9.
4. The database must allow this one addition to a completed sale, and only up to the open shortfall.

**What does not fill a shortfall:**

| Event | Behaviour | Why |
|---|---|---|
| **Stock count** | Closes the variant's open shortfalls without taking stock. | The count already reflects what left the shelf; taking it again would count it twice. |
| Return or cancelled sale | Stock goes up as it does today. | Those units are physically back on the shelf. |

**Until it is filled:**

| Area | Behaviour |
|---|---|
| Cost and profit | The short units count as no cost, so profit reads high. |
| Return in admin | The short units can't be returned. The message says stock is still owed. Today a fully short line would wrongly be called a service. |
| Cancel in admin | Allowed. Batches go back and the shortfall is cancelled. |

---

## 6. What is stored

| Change | Why |
|---|---|
| `sales`: till, time received | Which till sold it and how late it arrived. |
| `sales.source` = `pos`, number = till's receipt number | Admin shows it as a till sale. |
| `sales`: printed receipt number | What the customer holds, even if the saved number got `-D1`. |
| `sale_payments`: cash received | So the change can be shown again. |
| New `sale_flags`: sale, kind, details, created, resolved | The list a manager will work through. |
| New `sale_item_shortfalls` | Section 5. |
| New `held_sales`: sale ID, till, whole sale, reason, received, resolved | Section 4. |
| Rule: switched-off variants allowed on till sales | The database currently refuses them. |

Admin web sales keep every rule they have today: prices from the server, no short stock, no switched-off items.

Line notes stay on the till for now.

---

## 7. What can go wrong

| Case | What happens |
|---|---|
| Reply lost | The till resends; each saved sale answers `already_saved`. |
| Two sales printed with the same number | Both are saved; the second gets `-D1` and a flag. |
| The same sale arrives twice at once | The second finds the first and answers `already_saved`. |
| Server stops mid-batch | Finished sales stay; the rest are sent again. |
| Two tills sell the last piece | One takes it; the other records a shortfall. |
| An item or method is missing | The sale is held; the others are saved. |
| One sale keeps failing | It answers `retry` alone; others are saved. |
| Till switched off with unsent sales | 401. Sales stay on the tablet until admin pairs it again for that store. |
| Method now linked to another account | Money is recorded in the current account. |
| Someone with a stolen till token invents sales | Limited to that store, checked and rate limited; switching the till off stops it. |

---

## 8. Tests that prove it

1. A normal sale appears once, with the till's number, prices, payments, stock and account balances.
2. Sent three times, and twice at once: one sale.
3. Every row of section 3: the stated outcome and flag. A held sale sent twice is stored once and changes no stock or account.
4. Short stock: partly short, fully short, then filled by a purchase; closed by a count; untouched by another sale's return; return and cancel before and after.
5. A batch with one bad sale saves the others.
6. A 200-line sale and a 20-sale batch succeed; larger is refused.
7. Unpaired till, another store's sale, newer version.
8. Admin web sales still refuse a changed price, short stock and a switched-off item.

---

## 9. Files

| Area | Change |
|---|---|
| Database | One migration: columns, three tables, changed rules. |
| Server | New route under `/pos`; new `capabilities/sales/recordTillSale.ts` sharing the stock code with `recordSale.ts`. |
| Server | Shortfall filling in purchase receiving, opening stock and stock corrections. |
| Server | Returns and cancels understand shortfalls. |

## Not in step B

The till sending anything (step C), the admin screen for flags and held sales (chunk 15), a "short by" figure on admin stock screens, pay later (chunk 12).

---

## Answers (accepted 1 Dec 2026)

1. Newly recorded stock fills shortfalls, oldest sale first; a stock count closes them.
2. All the accept-and-flag rows in section 3 apply, and a sale is "old" after 30 days.
3. Flags and held sales are stored now; their admin screen comes later.

## Settled while building

| Point | What the code does |
|---|---|
| Which stock fills | Only the units just recorded, taken from that batch. |
| Count that matches the system | Allowed when it closes a shortfall; no stock moves. The admin stock sheet now sends it. |
| Count of one batch | Closes every open shortfall of that variant in the store. |
| Units closed by a count | Can never be returned, because no batch recorded them. |
| Cancel after filling | One reversal for each sale line and batch, so the database matches movements to batches by their totals. |
| Count during a sale | A stock correction waits for a sale of the same item to finish saving. |
