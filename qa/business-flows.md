# ZenZoo business flows (Step 1 of the code sweep)

Written 13 Dec 2026 from the docs and the server code. **Please correct anything that is not how your shop actually works.** The tests in Step 3 are built from this, so a wrong line here means a wrong test.

Section 1 is how money, stock and customers move behind the scenes. Section 2 is each business flow with what must change where. Section 3 lists the numbers that must always agree (the tie-outs). Section 4 is what I need you to confirm. Section 5 is what only a human can test.

---

## 1. How the system keeps its books

| Thing | How it works | Why it matters for testing |
|---|---|---|
| **Stock** | Stock is held in **batches** (one per delivery, with its own cost). Every change is a row in **stock movements** and the database updates the batch from it. Sales take from the oldest batch first. | Stock on hand can be recomputed from movements; cost of a sale comes from the batches it took from. |
| **Account balances** | Each money account (cash, bank, UPI) has a balance that the **database** changes automatically on a sale payment, refund, cancel, purchase payment, expense, transfer or customer payment. Each change writes an **account ledger** row. | Balance should always equal the sum of its ledger rows. A payment out that would take it below zero is refused until the person confirms it in a popup. |
| **Customer balance** | One signed number from the customer ledger: above 0 = customer owes the shop (pay later); below 0 = shop owes customer (store credit). Owing and credit cancel out. | Use it for dues, statements, "pay later" and credit refunds. |
| **A sale** | Priced by the server from the database (the screen's total is only a check). Saved as draft, lines, stock, payments, receipt number, then completed. All or nothing. A retry with the same id returns the same sale. | No double sales; the server and the screen must agree on the total to the paisa. |
| **A completed sale is never edited.** | Changes happen through a **return** (part or full) or a **cancel/void** (whole sale). A sale with any return can't be cancelled. | Old sales keep the price, tax, address and GSTIN they were made with. |
| **Returns** | Put units back into new batches at the cost they left at; refund = money out of the account, store credit on the customer, or nothing. Refund can't exceed the goods' value. Made-to-order items can't be returned (cancel the sale instead). | Stock, account, customer balance, GST report and profit all move together. |
| **GST** | Per store switch (GSTIN, business name, address). Per variant rate and "included / added on top". Tax per line after discounts, split half CGST / half SGST. **Admin billing only: the till does not do GST.** | Till sales in a GST store carry no tax by design (known, documented). |
| **Till sales** | Saved on the tablet, uploaded later in batches of up to 20. Server re-checks the arithmetic. Odd-but-real sales are **flagged** (saved) or **held** (not saved, no stock or money moved) and appear on Needs attention. Till can't do pay-later or store credit. | Same effects as an admin sale once saved. Duplicate uploads must give one sale. |
| **Shortfall** | A till sale for more than the recorded stock is saved; the missing units are "owed" and are filled automatically by the next stock received/added/counted, oldest sale first. | Stock never shows below zero; owed units must be exactly closed by the right receipts. |

---

## 2. Business flows

### F1. Set up the shop
Owner/manager creates: store(s) (name, address, phone, email), GST details, users and roles, payment methods and the accounts they land in, units, categories, expense categories, suppliers, customers, catalogue (products, variants, prices, GST rate, SKU/barcode, opening stock).
**Must be true afterwards**
- A product can be sold only after it is added to its store's **Catalogue** (or auto-import is on). Once added, it appears in: POS product grid and till catalogue; it shows in the purchase picker and stock lists from creation.
- A payment method is only usable once linked to an account; its money lands in that account.
- A store with GST on bills with tax; GST off bills without.
- Opening stock creates a batch, a movement, and shows in Stock.
- A user's role limits what they see and can do, and which stores they can open.

### F2. Buy stock
Place a purchase (supplier, lines, quantity, cost) → receive in one or more deliveries → pay the supplier in one or more payments.
**Must be true afterwards**
- Receiving creates one batch per line with the purchase cost, raises stock, writes a "purchased" movement, and fills any owed till units first.
- Can't receive more than ordered; can't receive on a draft or cancelled purchase.
- Paying: only on an ordered/received purchase; money leaves the chosen account (refused if the account lacks balance); supplier balance = purchase total − payments.
- Ledger shows one "purchase payment" row per payment.

### F3. Sell in admin
Pick items (variants, quantity, line and bill discount), optional customer, pay with one or more methods (cash change handled), or put part on store credit / pay later (needs a customer).
**Must be true afterwards**
- One sale with a receipt number (`A-…`), correct subtotal, discount, tax, total.
- Stock down by the quantity, from the oldest batches; sale cost = those batches' costs; selling more than stock is refused.
- Each payment goes into its method's account; ledger row "sale payment".
- Pay-later / store credit changes the customer balance (and store credit can't exceed what the customer holds).
- GST store: tax per line, CGST/SGST halves; sale remembers the GSTIN, business name, address.
- Shows in: Sales list, sale page, Transactions/ledger, Dashboard (sales, profit), GST report, customer page.

### F4. Return or cancel
Return part or all of a sale (reason, items, refund as money / store credit / none) or cancel the whole sale.
**Must be true afterwards**
- Return: units back in stock (new batches, original cost); refund value = the line's share of what was paid (discount and tax included); money out of the chosen method's account, or store credit on the customer; can't return more than sold, can't return twice.
- Cancel: all units back, payments leave the accounts, any customer-account entries reversed, receipt number stays marked voided; blocked if the sale already has a return.
- Dashboard sales and profit, GST report (tax taken back in the month of the return), customer statement all follow.

### F5. Sell on the till (offline then upload)
Till saves the sale locally, uploads when online.
**Must be true afterwards**
- Server accepts → same effects as F3 (stock, account, ledger, Sales list marked "Till").
- Same sale uploaded twice → one sale. Different content with the same id → rejected.
- Odd cases are flagged (price changed, short stock, item/method switched off, customer/cashier archived or missing, late, duplicate receipt number, clock wrong) and listed on Needs attention; money and stock already counted.
- Items or payment methods the server doesn't have → held; no stock or money moved; resolved by swapping the item/method then "Try again", or "Mark as settled".
- Owed stock closes by itself when stock is received/added/counted.

### F6. Customer dues
Pay later sale → customer owes; customer pays (with an option to keep extra as store credit).
**Must be true afterwards**
- Balance = credit sales − payments − credit returns (± store credit use). Statement lists every entry and ends at the balance.
- A customer payment adds to the chosen method's account and ledger.

### F7. Expenses
Add an expense (lines with categories, account) as **paid** or **pending**; pay a pending one later; edit or delete.
**Must be true afterwards**
- Paid expense takes its total out of the account at once; pending moves no money until paid; deleting/editing a paid one reverses or adjusts the account correctly.
- Dashboard expenses by category match.

### F8. Stock movements and account transfers
Add, remove or count stock by hand; transfer money between accounts.
**Must be true afterwards**
- Count sets stock to the counted number via a movement and closes owed units; removing more than exists is refused; adding with no batch needs a cost.
- Transfer moves money from one account to another (two ledger rows), refused if the source lacks balance or both accounts are the same.

### F9. Change things after the fact
Change a price, GST rate, cost, product/variant name, customer details, store address, GST switch; switch an item/method/customer off; edit a purchase after receiving.
**Must be true afterwards**
- Old sales, returns, statements and reports keep their original values (price, tax, GSTIN, address, name as sold).
- New sales use the new values; an open bill takes the new price/rate.
- Switched-off items can't be sold in admin; switched-off methods can't be chosen.

### F10. Roles and store access
Owner, manager, cashier (and any custom role). Checked functionally only: each role sees the menu items and can do the actions its permissions allow, and only in its own stores. Deep security attacks are for the later round.

---

## 3. The tie-outs (checked after every flow)

| # | Must always agree |
|---|---|
| T1 | Stock on hand per variant per store = received + added + returned − sold − removed ± counted. Batches' remaining ≥ 0. |
| T2 | Each account balance = sum of its ledger rows (and = opening balance + all movements). |
| T3 | Supplier owed = sum of purchase totals − sum of purchase payments. |
| T4 | Customer balance = sum of the customer ledger = what their page and statement show. |
| T5 | Sale total = lines + tax − discounts, and = sum of its payments (cash, accounts, credit, pay later). |
| T6 | Sale cost = sum of (batch quantity × batch cost) used; profit = kept sales − cost − expenses as the dashboard defines it. |
| T7 | GST report tax for a month = tax on that month's sales − tax on that month's returns; CGST + SGST = tax. |
| T8 | Dashboard totals (sales, refunds, profit, expenses) for a period = the sums from the Sales and Expenses lists for the same period. |
| T9 | Open owed-stock units = flagged "short" sale quantity − units already filled. |
| T10 | Each till sale appears once, with a unique receipt number (or `-D1` flagged); no stock or money from held sales. |
| T11 | An old sale opened after a price/rate/address change still shows its original values. |

---

## 4. Things I found that look like rules or gaps: please confirm

1. **Till sales in a GST store carry no tax** (documented, parked). Tests will expect no tax on till sales. Is that OK for production, or is a GST store on the till a blocker?
2. **Cancel is blocked once a sale has any return.** Tests expect that refusal. Correct?
3. **Made-to-order / service items can't be returned,** only the whole sale cancelled. Correct?
4. **An account may go below zero, after a confirmation.** A refund, sale cancellation, supplier payment, expense or transfer asks first. Decided, because entries are typed by hand and often late.
5. **Owing and store credit cancel out.** A customer with credit can't be put "on account" until the credit is used. Correct?
6. **Purchase returns** (to the supplier) exist in the database but I found no admin screen or action for them. I'll treat them as not built and not test them. Correct?
7. **Receipt numbers:** admin sales `A-…`, returns `RET-…`, till sales `T<n>-…`. Are gaps from cancelled sales acceptable (a cancelled sale keeps its number)?
8. **Roles:** which roles do you ship with (owner, manager, cashier)? What should a cashier be able to do in admin?
9. **Editing a purchase after receiving** and **editing a paid expense**: should these be allowed? I'll test what the system does and report anything inconsistent with the books rather than assume.
10. **Stores:** will production have more than one store per business at launch? (Decides how much transfer and cross-store testing is worth it.)

### Answers (13 Dec 2026)

- Questions 1–7, 9: confirmed as written ("fine as per plan").
- **Q8 Roles:** ships with **owner and manager only**. A cashier role is created by the shop if wanted. Tests use owner and manager, plus one custom cashier-style role created in the test data to check that limits work.
- **Q10 Stores:** production has **more than one store per business**, and the customer is ready for it. Multi-store is in scope for the sweep, see F11.

### F11. More than one store (added from Q10)

Each store has its own stock, batches, receipt numbers, GST details and address, and its own till. Payment methods and accounts can be limited to a store.
**Must be true afterwards**
- A sale, purchase, expense, stock movement or return in store A never changes store B's stock, accounts or reports.
- A user limited to store A can't see or act on store B (menus, lists, direct links).
- Lists and reports show the right store when switching stores, and totals across stores equal the sum of each store.
- GST on in store A and off in store B: each bills correctly; each sale keeps its own store's GSTIN and address.
- A till is paired to one store; its sales land in that store only.
- A payment method or account limited to one store isn't offered in the other.
- Account transfers: allowed within a store's accounts; check whether cross-store transfers are possible and that both sides' balances and ledgers stay right.

---

## 5. What only a human can check (known now)

- Real printer output on 58 mm and 80 mm paper, cut, reprint, paper-out behaviour.
- Camera and hardware barcode scanner on the tablet.
- Installing the app on a real tablet, pairing, updating, and the app surviving a real restart or a flat battery.
- Whether screens look right and are easy to use on the real tablet and the shop's monitor.
- Real Wi-Fi drops (I can simulate offline for the API, not a real device).
- Whether the numbers on printed bills and the GST report are what your accountant expects (rate slabs, HSN digits, invoice numbering: your own notes already say to confirm this).
