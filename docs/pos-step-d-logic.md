# Step D logic: the till's sales history and reprint

Status: **approved and built 3 Dec 2026.** This is the scope of the feature. Covers chunk 11 of [pos-sales-chunks.md](pos-sales-chunks.md). Code facts checked 3 Dec 2026. Builds on steps A to C ([A](pos-step-a-logic.md), [B](pos-step-b-logic.md), [C](pos-step-c-logic.md)).

**Result of step D:** the **Sales** screen on the till shows the sales this tablet really made, with whether each has reached the server, and any of them can be reprinted. Every made-up sale is removed from the till.

**Today:** the Sales screen, its detail page, returns and cancellations all run on made-up sales (`SEED_SALES`) and a made-up list of payment methods and accounts.

---

## 1. Where the list comes from

**Story:** a customer comes back an hour later: "Can I have my bill again?" Asha opens **Sales**, types the receipt number and taps **Reprint**, with or without internet.

| Rule | Logic |
|---|---|
| Source | The tablet's own saved sales (`local_sales`), the same copy that was printed and uploaded. No network needed. |
| Whose sales | Only this tablet's. Other tills' and admin web sales stay in admin. |
| Order | Newest first, 25 to a page, read page by page from the database, so 50,000 sales stay quick. |
| Updates | The list refreshes when a sale is saved or its upload state changes (step C already announces both). |

---

## 2. What each row shows

| Column | From |
|---|---|
| Receipt number | The printed number. If the server saved it as `-D1`, that is shown under it. |
| Date and time | When it was sold, in the tablet's time. |
| Customer | Name saved with the sale, or Walk-in. |
| Items | Count of units. |
| Payment | Method names, e.g. "UPI + Cash". |
| Total | The sale's total. |
| **Upload** | **Uploaded**, **Waiting** or **Needs attention**. |

Tapping a row opens the detail page: lines, discount, payments with cash received and change, the cashier, the upload state and, if the server flagged it, what it flagged in plain words (for example "The price had changed on the server").

---

## 3. Search, filters and totals

| Control | Logic |
|---|---|
| Search | Receipt number, customer name or item name. |
| Date | Today, yesterday, last 7 days, last 30 days, this month, last month, or a range. **Today** is the default. |
| Payment method | The methods found in this tablet's sales. |
| Upload | All, waiting, needs attention. |
| Totals at the top | Number of sales, total, discounts and **cash received** for the filtered list, so the cashier can count the drawer at the end of a shift. |

The "received into account" filter goes: the till doesn't know accounts.

---

## 4. Reprint

1. The copy is built only from the saved sale: same number, time, lines, prices, payments and change.
2. It is marked **DUPLICATE** at the top.
3. It prints the number on the customer's original receipt, even if the server saved a `-D1`.
4. Works with no internet. With no printer set up, the cashier is told to add one in Settings (as today).

---

## 5. Returns and cancellations

Not in step D (chunk 16). They change stock and money on the server, so they need the internet and the server's view of the sale.

- The **Return items** and **Cancel sale** buttons are removed from the till for now.
- The detail page says: "Returns and cancellations are done in admin for now."
- A sale cancelled or returned in admin still shows as sold on the till (the till isn't told). The detail page says so.

---

## 6. How long the tablet keeps sales

| Rule | Logic |
|---|---|
| Kept | Every sale for **90 days**. |
| Then | An **uploaded** sale older than 90 days is deleted from the tablet; the server keeps it for good. |
| Never deleted | A sale that is waiting or needs attention, however old. |
| When | Once a day, when the app starts. |

---

## 7. Storage

A new tablet database step adds the columns the list searches and filters on (customer name, item names, method names, cash received). Sales saved before it get them from their saved copy the first time the app starts. Nothing is sent to the server.

---

## 8. Awkward cases

| Case | What happens |
|---|---|
| A saved copy can't be read | The row shows its number and total with "This sale can't be shown"; no reprint. |
| A sale from before the tablet was paired again | Still listed and reprintable. |
| Tablet moved to another store | The old store's sales stay listed, marked with that store's name, until 90 days pass. |
| Tablet clock wrong | Shown in the time the tablet saved; the server's flag explains it. |
| Thousands of sales | Paged from the database; search and totals run in the database. |
| A sale saved while the list is open | Appears at the top. |

---

## 9. Tests that prove it

1. Ten real saved sales appear with the right figures, upload state and server number.
2. Search, every filter and the totals, checked against the saved sales.
3. Reprint text matches the original receipt plus DUPLICATE, with the original number.
4. 90-day clean-up keeps waiting and needs-attention sales and anything newer.
5. 20,000 sales: a page and the totals come back quickly.
6. The made-up sales are gone from the app.
7. On the tablet: sell, open Sales, reprint, offline and online.

---

## 10. Files

| Area | Change |
|---|---|
| Till storage | New step: search columns and backfill; queries for the list, totals and clean-up. |
| Till screens | `SalesScreen`, `SaleDetailScreen`, `SalesFilterPanel` on real data; reprint from the saved sale. |
| Till | Remove `SEED_SALES`, the mock payment options and the mock return flow (`ReturnPanel`, `salesStore`). |
| Server | No change. |

## Not in step D

Returns and cancellations on the till (chunk 16), the admin screen for flagged and held sales (chunk 15), offline limits and unsent-sale warnings (chunk 14), showing other tills' sales on this tablet.

---

## Answers (accepted 3 Dec 2026)

1. The till shows only its own sales; admin shows all.
2. Sales stay on the tablet for 90 days; unsent ones are never deleted.
3. Return and Cancel are removed from the till until chunk 16.

## Settled while building

| Point | What the code does |
|---|---|
| Discount shown | The till gives only a bill discount, so the detail shows one "Bill discount" line. |
| Cash received | Cash taken towards the sales, not the notes handed over, so change doesn't inflate it. |
| Upload filter | Also offers "Uploaded", besides waiting and needs attention. |
| Damaged saved copy | Listed by number and total; never matched by a search; can't be opened or reprinted. |
| Clean-up | Runs when the app opens, at most once a day. |
