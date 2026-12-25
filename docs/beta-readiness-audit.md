# ZenZoo beta readiness audit

23 December 2026. Tested through the code and the server, not visually. Security was left out, as asked. No product code was changed.

## The short answer

**Not ready for a real shop yet.** Basic selling is accurate: across 135 random sales with discounts, returns and cancellations, every rupee and every unit of stock matched a hand calculation. But ten problems should be fixed before the beta.

| # | Must fix before the beta | Area | Proof |
|---|---|---|---|
| 1 | The dashboard, which is the home page, stops opening once a shop has some history | Dashboard | Tested |
| 2 | Sales fail when three or more are saved at the same moment | Point of sale | Tested |
| 3 | The POS app charges no GST | App | Tested |
| 4 | The POS app shows made-up customer orders on every till | App | Code |
| 5 | If the POS app restarts without internet, nobody can sell | App | Code |
| 6 | A crash of the POS app loses every open bill | App | Code |
| 7 | The dashboard leaves out UPI, card and bank money | Dashboard, accounts | Tested |
| 8 | A purchase that has been paid for can be cancelled, and the money stays gone | Purchases, accounts | Tested |
| 9 | Sales totals take many seconds, then show ₹0 when they fail | Sales list | Tested + code |
| 21 | A bill with 100 different items can't be saved in the web admin | Point of sale | Tested |

Problems 1 and 2 have small fixes. If the beta shops will only use the web admin, 3 to 6 can wait.

**How to read "Proof".** *Tested* means I made it happen on a running copy of the server. *Code* means I followed the exact lines that cause it, but did not run it on a device.

## How I tested

- I ran your server code against a new, separate database. Your development database was not touched.
- I wrote my own test scripts. I did not use any earlier test or report.
- For speed, I filled test shops with 30 or 100 bills a day, three items per bill, plus one large shop with 36,500 bills, 2,000 products and 3,000 customers. These bills were inserted directly into the database.
- Everything ran on your PC. A production server will give different times, but the same patterns.

---

# Part 1: Must fix before the beta

## 1. The dashboard stops opening once a shop has some history

**What happens.** The home page shows "Something went wrong. Please try again." It opens on the last 7 days, so a shop with 100 bills a day hits this after about two weeks.

| Range picked | 30 bills a day | 100 bills a day |
|---|---|---|
| Today | about 1 s | about 1 s |
| 7 days (what opens first) | 2.1 s | **Fails** |
| 14 days | 3.3 to 5 s | **Fails** |
| 30 days | **Fails** | **Fails** |

**How I found it.** I asked for each range twice in each test shop.

**Why it breaks.** There are three causes on top of each other:

1. The dashboard loads every bill, with every item on it, for the chosen range *and* the same length of time before it. Seven days really means fourteen.
2. It must finish within 5 seconds or it is stopped.
3. The database is asked for items in a very slow way: one long condition naming every item separately. For 4,500 items that took 2.9 seconds. Asking for the same items as a simple list took 0.03 seconds.

There is also a hard limit. Above about 8,000 items (roughly 2,700 bills of three items) the database refuses the question completely: "too many bind variables, expected maximum of 32767, received 36001". **Raising the 5-second limit alone will not fix this.**

**Where.** `server/api/src/capabilities/reads/getDashboard.ts`, the `sales.findMany` near line 143.

**Fix.** Have the database add up the totals per day, per product and per category, instead of sending every bill to the server.

## 2. Sales fail when several are saved at the same moment

**Fixed 25 Dec 2026.** See problem 3 in [pos-crash-test-findings.md](pos-crash-test-findings.md).

**What happens.** The cashier sees "Something went wrong. Please try again." on a perfectly good sale. The sale is not saved. Pressing the button again normally works.

| Sales at the same moment, same shop | Saved | Failed |
|---|---|---|
| 1 | 10 | 0 |
| 2, one payment each | 16 | 0 |
| 3, one payment each | 17 | **7** |
| 5, one payment each | 16 | **24** |
| 2, each split between cash and UPI in opposite order | 17 | **7** |

In that last case a second run failed 12 out of 24. Opposite transfers between two accounts at the same moment failed 4 out of 24.

**How I found it.** I sent sales at the same instant for *different* products, so stock was not the reason. The database log says "deadlock detected" each time.

**Why it breaks.** Saving a payment first takes a light hold on the money account, then asks for a full hold to change its balance. When several sales have the light hold, each waits for the others to let go. The database ends the standoff by cancelling some of them.

**Where.** The `adjust_account_balance` database function, last defined in `prisma/migrations/20261216000000_confirmed_negative_balance/migration.sql`, line 22.

**Fix, already tried on the test database:**

- Change `FOR UPDATE` to `FOR NO KEY UPDATE` in that function. With only this change, all 90 sales in the same test were saved, and five at once dropped from about 2.7 s to 1 s.
- For split payments and transfers, also always handle accounts in the same order. I have not tested this part.
- Retry automatically when the database reports this error.

**How likely is it?** One counter will rarely see it. Several counters, or tills sending saved sales after the internet returns, will. The app keeps its unsent sales and tries again, so those are delayed, not lost.

## 3. The POS app charges no GST

**What happens.** For a shop with GST on, the same ₹100 item with 18% GST on top costs:

| | Customer pays | GST recorded |
|---|---|---|
| Web admin | ₹118 | ₹18 |
| POS app | **₹100** | **₹0** |

The shop loses ₹18 but may still owe it. The app's receipt has no GST number and no tax lines. The server accepts the sale without any warning. The GST report shows app sales as one separate total, not as taxed sales.

**How I found it.** I turned GST on for a test shop, paired a till, and sold the same item both ways.

**Why it breaks.** GST was never built into the app. The product list sent to the app has no GST information, so the app cannot know about it.

**Where.** `apps/pos` has no GST code. Also the server's `pos/` catalogue sync and `sales/recordTillSale.ts`.

**Fix.** Send GST details to the app and use the shared pricing code there. Until then, **block pairing a till for a shop with GST on**.

## 4. The POS app shows made-up customer orders on every till

**What happens.** Every till opens with three QR orders that nobody placed: "Table 4 · Kavya", "Table 7 · Arjun" and "Table 2 · Nisha". Opening one gives an empty bill, because its items do not exist in the shop.

**Why it breaks.** Sample data from the design stage is still loaded, with nothing limiting it to development.

**Where.** `apps/pos/features/billing/usePosBills.ts`, line 120.

**Fix.** Start with an empty list and hide QR orders until they are real. This is a one-line change.

## 5. If the POS app restarts without internet, nobody can sell

**What happens.** Selling offline works only while the app stays open. If the tablet restarts, or Android closes the app, the cashier must enter a PIN, and that needs the server. With no internet, the shop stops selling.

**Why it breaks.** The sign-in is kept only in memory, and the PIN can only be checked online.

**Where.** `apps/pos/services/api/tillSession.ts` and the server's `/pos/sign-in`.

**Fix.** Keep the last sign-in safely on the device, or let the PIN be checked on the device while offline.

## 6. A crash of the POS app loses every open bill

**What happens.** Bills in progress, including held ones, disappear if the app closes. Completed sales are safe.

**Why it breaks.** Open bills are held only in memory, while completed sales are saved on the device.

**Where.** `apps/pos/features/billing/usePosBills.ts`.

**Fix.** Save open bills to the on-device database after each change, and restore them on opening.

## 7. The dashboard leaves out UPI, card and bank money

**What happens.** I made one ₹200 UPI sale. The account held ₹200. The dashboard's "Money in your accounts" showed **₹0**.

**Why it breaks.** New shops get a "Main account" that belongs to the whole business and receives UPI, card and bank money. The dashboard only looks for accounts belonging to one store, so it shows just the cash drawer.

**Where.** `getDashboard.ts`, the `payment_accounts.findMany` with `where: { tenant_id, store_id }`.

**Fix.** Include business-wide accounts, labelled "shared by all stores".

## 8. A purchase that has been paid for can be cancelled

**What happens.** On a ₹1,000 purchase I recorded ₹900 twice. Both were accepted, so ₹1,800 left the cash account. I then cancelled the purchase. It was accepted, and the ₹1,800 did not come back.

**Why it breaks.** Two checks are missing: whether payments add up to more than the bill, and whether a purchase being cancelled already has payments.

**Where.** `actions/createPurchasePayment.ts` and `actions/setPurchaseStatus.ts`, line 34.

**Fix.** Refuse payments above what is owed. On cancelling, either refuse or ask to record the refund.

## 9. Sales totals are slow, then show ₹0

**What happens.** The figures above the sales list cover every sale ever made, unless a date is picked.

| Shop with 30 bills a day | Wait for the totals |
|---|---|
| 7 days | 1.1 to 1.6 s |
| 30 days | 4.4 to 4.9 s |
| 60 days | 9 to 10 s |

With a full year at 100 bills a day, it is stopped after 30 seconds. While waiting *and* after a failure, the page shows **Revenue ₹0 and Profit ₹0** with no error. An owner could believe it.

**Why it breaks.** Opening the page reads every bill in full, 500 at a time, just to add them up. Each search or filter does it again. It has the same slow item lookup as problem 1.

**Where.** `reads/listSales.ts` (`eachMatchingSale`), and `apps/admin/features/sales/SalesTable.tsx` line 178, where missing figures become 0.

**Fix.** Let the database add up the totals, open on "Last 30 days", and show "-" or an error instead of ₹0.

---

# Part 2: Fix soon

## Selling, stock and money

| # | Problem | What I saw | Fix |
|---|---|---|---|
| 10 | **Pressing save again after a lost reply can record money twice** | Sending the same deposit, transfer, expense, customer payment or purchase payment twice recorded it twice. Sales are protected; I sent one three times and it saved once. | Give each form an id, as sales already do |
| 11 | **Changing a product's unit rewrites its stock** | 50 kg of rice became 50 g, still at ₹60. 2.5 L of oil changed to pieces could no longer be sold. | Block the change while there is stock |
| 12 | **A sale with a service and a product can get stuck** | After returning the product, the service cannot be returned ("Cancel the sale instead"), and the sale cannot be cancelled ("has items returned already") | Allow a refund for services |
| 13 | **Money can be refunded on a sale the customer never paid for** | On a ₹1,000 pay-later sale, the server allowed a ₹1,000 cash refund, and the customer still owed ₹1,000. "Refund" is the first choice on the screen. | Reduce what is owed first |
| 14 | **Profit is too high when the app sells more than the stock** | Selling 500 biscuits with fewer than 50 in stock showed ₹47,620 profit on ₹50,518. The missing stock is counted as costing nothing. | Use the last known cost, or mark profit as incomplete |
| 15 | **Returns change past days** | A return made today lowered the revenue of three days ago. Today showed nothing, though the cash left today. | Decide which day a return counts on |
| 16 | **An item switched off in the catalogue can still be sold** | It leaves the list, but a cart that already holds it goes through | Check again when saving |
| 17 | **The dashboard's "to collect" covers all stores, not the one selected** | A second store with no sales showed ₹100 to collect, owed to the first store | Count one store, or label it "all stores" |

## The POS app

| # | Problem | Proof |
|---|---|---|
| 18 | **Weighed goods cannot be sold properly.** Quantity only moves by 1, so 0.5 kg is impossible. Items with a custom price do not appear at all. | Code |
| 19 | **Small gaps.** The receipt has the store name but no address or phone. The side menu always says "Counter 1". | Code |

---

# Part 3: Performance

Problems 1, 2 and 9 are also the most serious speed problems.

## 20. About 20 actions fail when several people use the system at once

| Requests at the same moment | Normal page | Stock history | Add stock |
|---|---|---|---|
| 8, small server (5 connections) | all work | **6 of 8 fail** | **6 of 8 fail** |
| 20, small server | all work | **18 of 20 fail** | **19 of 20 fail** |
| 20, this PC (17 connections) | all work | **17 of 20 fail** | **16 of 20 fail** |

**Why it breaks.** The server has a fixed number of database connections. These actions take one, and then need a *second* one to check store access. When every connection is held by a request waiting for its second, nobody can move, and all of them fail after about 2 seconds.

This is shared by **all shops on the server**, so one busy shop can cause errors in another.

**Where.** `assertStoreAccess()` is called inside an open `runInTenantContext()`. This includes changes to stock, products, variants, units, accounts, expenses, purchases, deliveries and purchase payments. `recordStockMovement.ts` line 49 is an example.

**Fix.** Pass the open connection into the check, or do the check first. It is a simple change repeated in each file.

## 21. Large bills can't be saved in the web admin

| Different items on the bill | Time to save, three tries |
|---|---|
| 1 | 0.4 to 0.7 s |
| 20 | 1.3 to 1.9 s |
| 50 | 2.3 to **4.9 s** |
| 100 | **Failed all three times**, just after 5 s |

**Why it breaks.** Each item is saved with several separate trips to the database, and the whole sale must finish within 5 seconds. On a slower server, or one far from its database, smaller bills would fail too. Trying again does not help. Sales uploaded by the app get 30 seconds.

**Where.** `actions/createSale.ts`, line 23.

**Fix.** Give web sales the same 30 seconds now. Later, save all items in one go.

## Other slow spots

| What | Measured | Comment |
|---|---|---|
| Opening the point of sale, 2,000 products | 1.1 to 1.5 s, 631 KB | Loads everything each time |
| Customers, 3,000 | 1.8 to 4 s, 702 KB | Needs pages and a server search |
| Catalogue, 2,000 products | 1.1 to 1.6 s | Same |

Fast enough: a page of the sales list (0.4 to 0.5 s, even for 36,500 bills), sales search (under 1 s), current stock (0.3 s), and the GST report (0.4 s).

---

# Part 4: Possible problems, not proven

I read code that suggests these, but did not make them happen:

- **A stuck connection could stop the app updating.** Its catalogue and customer downloads have no time limit.
- **Signing out in the middle of a sale.** The web sign-in lasts 12 hours. If it ends during a sale, the page goes to sign-in and the cart is probably lost.
- **Editing a product can save halfway.** The product, unit and variants are saved separately.
- **"Sale not found" on a brief failure.** The sale page shows this for any error.
- **The stock page may load forever.** It does not handle a failed load.

---

# What held up well

- **The figures.** Three random runs of 45 sales each, with part quantities, discounts, returns, cancellations and pay later, one of them with GST. Revenue, refunds, cash, UPI and stock all matched exactly.
- **The last item.** Three tills tried to sell it at once: one succeeded, two were told it was out of stock.
- **Repeated sales.** The same sale sent several times was saved once.
- **App uploads.** Duplicates, repeated receipt numbers, wrong clocks, switched-off payment methods and low stock were all saved, and flagged where needed.
- **A disconnected till.** Its unsent sale was accepted after pairing again.
- **Cancelling a sale after moving its cash.** It asks for confirmation first.
- **Code type checks.** The web admin and server pass. The POS app has one error, a mismatch between shared design packages; I did not see it affect the app.
- **Receiving goods.** It refuses more than was ordered.

# What I did not test

- The app on a real device, printing, or barcode scanning. App findings come from its code, plus real uploads to the server.
- Your production server's speed and settings.
- Vendors, settings and staff roles in depth. Employees and slot management are hidden and use sample data, so I skipped them.

# Suggested order

1. **Quick fixes:** the account lock (2), the time limit for large bills (21), sample QR orders (4), dashboard accounts (7), and ₹0 shown on failure (9).
2. **Larger, before the beta:** dashboard and sales totals (1, 9), purchase checks (8), and the connection problem (20).
3. **Before any shop uses the app:** GST or a block on it (3), offline sign-in (5), and saved open bills (6).
4. **During the beta:** everything else in Part 2, starting with double recording (10) and unit changes (11).
