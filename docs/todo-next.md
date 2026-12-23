# To do next

13 Dec 2026. Nothing below is built yet. Tick a box when it ships.

## 1. Different roles for the same person in each store

**Goal:** Mathi is a Cashier in Store 1 and a Manager in Store 2, with one login and one password. A store switcher changes his role, so the modules and permissions he sees change with it.

**Today:** a person has one membership per business and so one role for every store. `membership_store_access` only narrows which stores they can open, and no row means every store. Adding the same email a second time is refused ("Someone with that email already exists"). Nothing in Admin lets the Owner pick stores for a user.

- [ ] Write the plan (`docs/store-roles-plan.md`): the data model, the edge cases and the order of work. Open question: keep one login per email with a role **per store**, or keep one role and only add store pickers first.
- [ ] Data: give each store access row its own role (`membership_store_access.role_id`). Existing users keep their current role in every store they can reach, so nothing changes for them.
- [ ] Server: read the actor's role for the **store being used**, not the membership's single role, in permission checks and in `assertStoreAccess`. Every store-scoped capability follows.
- [ ] Server: adding an email that already exists in the business adds a store and role to that person instead of failing. The password stays as it is and is never changed by this.
- [ ] Owner rules: the Owner role stays single and fixed, and it applies to every store.
- [ ] Admin: **Add user** and **Edit user** get a store picker, one role per store ("Store 1: Cashier, Store 2: Manager").
- [ ] Admin: the store switcher changes the active role. Menus, pages and buttons follow that store's permissions straight away, with no sign-in again.
- [ ] Till app (`apps/pos`): the sign-in and PIN use the role of the store the till belongs to.
- [ ] Edge cases to cover: removing a person from one store, the last Owner, a person with no role in the store being opened, and sessions already open when a role changes.
- [ ] Tests, and a manual QA pass added to `docs/test-plan.md`.

## 2. Scan a batch barcode at the admin POS

**Goal:** scanning a batch barcode, or typing it into the search box, adds that exact batch to the cart. Full plan: [batch-barcode-scan-plan.md](batch-barcode-scan-plan.md).

- [ ] **Fix labels first:** draw Code 128 so batch labels have bars. Today they print blank, because the batch codes aren't EAN-13.
- [ ] Server: `findSaleBatch` read, so a code can be looked up.
- [ ] Server: a sale line can name a `batchId`, and stock comes only from that batch.
- [ ] Admin cart: lines belong to a batch or to "any batch" (new cart key).
- [ ] POS search and scan catcher: SKU first, then batch barcode, then the normal search result.
- [ ] Edge cases 1 to 18 from the plan, tests, and the QA pass.
- [ ] Decide the three open questions at the end of the plan.

## 3. Receive more than ordered (free items from the supplier)

**Goal:** a delivery can bring more than was ordered, because suppliers sometimes add freebies (order 10, receive 12). The extra units go into stock and are marked as free.

**Today:** `receiveLines.ts` refuses it: "Only N still to come on one of these lines." The batch cost is always the ordered line's unit cost, and the purchase total is what was ordered.

- [ ] Write the plan (`docs/receive-extra-plan.md`) and settle the open questions below.
- [ ] Server: when a received quantity is above what is still to come, accept it and split it into the **ordered part** (costed as today) and the **free part** (its own batch, so each batch keeps one cost).
- [ ] Server: the free part costs ₹0 by default, so profit on those units is right. Open question: allow typing a cost for the freebie, or spread the ordered cost over all units (a lower cost per unit)?
- [ ] Server: the amount owed to the supplier **doesn't change** for the free units. The purchase total, supplier balance and GST input stay as ordered.
- [ ] Server: record why (`Free from supplier`) on the stock movement, so stock history shows it. Check that no database rule compares received units with ordered units, and add a migration only if one does.
- [ ] Server: a purchase counts as fully received when the ordered part is in, whatever the free part is. Extras on a later delivery of the same line follow the same rule.
- [ ] Admin receive screen: the quantity box accepts a number above "still to come". The extra is shown as "+2 free" under the line and in the review before saving.
- [ ] Admin: the purchase detail and stock history show free units (for example `10 ordered + 2 free`). Each free batch gets its own barcode and label like any other batch.
- [ ] Edge cases to cover: receiving extras on a line with nothing left to come, a returned-to-supplier line, weighed items with decimals, a typo (a huge number such as 1200 for 12 needs a warning before saving), and a delivery with only extras.
- [ ] Tests, and a manual QA pass added to `docs/test-plan.md`.

## 4. Understand how people use the product, and improve the experience

Added 15 Dec 2026. Research only for now; no code until the findings are agreed.

**Goal:** read the server logs and usage data, learn how people really use ZenZoo, and turn that into a ranked list of improvements.

**Today:** there is little to read. The server only prints failures to its console and keeps no log file. It doesn't record page visits, request times or refused actions. The Audit log page runs on stand-in data in the browser, not real server entries. The only database looked at so far is the local development one (2 businesses, 28 sales, 16 purchases), which may be mostly our own testing.

- [ ] Find out where real usage is: is any shop using a hosted server, and can its logs and database be read?
- [ ] Read what the database already shows, as totals only, with no customer details: which modules are used or never touched, sales and purchases per day, cancellations, returns and stock corrections. First lead: 7 of 35 variants have a selling price of ₹0.
- [ ] Watch or talk to a few real users (owner, cashier) doing a sale, a purchase and adding a product. Note where they stop or click twice.
- [ ] Decide what to record from now on: page opened, action done, action refused and why, time taken. Settle privacy (no customer names, phones or amounts) and how long it is kept.
- [ ] Decide whether the Audit log gets real server entries as part of this.
- [ ] Write the findings (`docs/usage-findings.md`): what people do, where they struggle, and improvements ranked by how many people they help. Include what is already known from [loader-audit-report.md](loader-audit-report.md).

## Later

- [ ] Batch scanning on the tablet till app (needs batch codes in the sync).
- [ ] A selling price or expiry date per batch.
