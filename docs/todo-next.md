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

## 5. Ingredient consumption for made-to-order items

**Goal:** selling a made-to-order item (for example a custard cake slice or a sundae) uses up its ingredients from stock, so stock, cost and profit stay right without anyone counting by hand.

**Today:** nothing links a made-to-order item to the ingredients it uses, so selling one takes no ingredient stock. The design notes already plan for this: it's the "Made" facet (recipe) in `docs/requirements.md` (F-17), and recipe consumption is a new stock movement type, not a redesign (`docs/db-design.md`).

- [ ] Write the plan (`docs/ingredient-consumption-plan.md`): the data model, the edge cases and the order of work.
- [ ] Data: a recipe per made-to-order item, listing each ingredient and the quantity used per one item (ingredients are ordinary stocked items; units can be decimal, such as 0.25 kg).
- [ ] Data: a new stock movement type for "used in a recipe", so stock history shows why an ingredient went down. Additive migration only.
- [ ] Server: completing a sale takes each ingredient's quantity from its batches (oldest first, as sales do now), inside the same transaction as the sale.
- [ ] Server: the item's cost is the cost of the ingredients actually used, so profit on made-to-order items is right.
- [ ] Server: voiding a sale or returning an item puts the ingredients back (a reversal movement, as for normal stock).
- [ ] Admin: set up the recipe on a made-to-order item (add ingredients and quantities, see the cost it works out to).
- [ ] Edge cases to cover: an ingredient runs short mid-sale (block, or sell and flag it like short stock on the till), a recipe changed after sales were made (old sales keep their old cost), the same ingredient used by several items, and decimal quantities.
- [ ] Tests, and a manual QA pass added to `docs/test-plan.md`.

**Decide:** if an ingredient is out of stock, should the sale be blocked or allowed with a warning?

## 6. Batch preparation for ingredients made ahead (prepared ingredients)

**Goal:** some ingredients are made in advance for the day, such as custard cream cooked in the morning. Record that batch once ("made 5 kg of custard cream from these raw items"), and let made-to-order items use the prepared ingredient from it all day.

**Why it matters:** without this, the raw items (milk, sugar, custard powder) are used up when someone remembers to note it, and the custard cream itself is invisible to stock. With it, raw stock goes down when the batch is made, and the prepared batch is counted, costed and can run out.

- [ ] Write the plan (`docs/prepared-batch-plan.md`). Build it together with item 5, because a recipe can use a prepared ingredient as well as a raw one.
- [ ] Data: mark an item as "prepared in-house" and give it its own recipe (raw items in, a yield out, such as 2 kg milk + 300 g sugar + 150 g powder make 2.4 kg of custard cream).
- [ ] Data: a "preparation" record per batch made: date and time, who made it, quantity made, and the raw items used. The result is a normal stock batch with its own barcode and label, so it can be counted and sold from like any other batch.
- [ ] Server: making a batch takes the raw items out of stock (a "used in preparation" movement) and adds the prepared batch in one transaction. Its unit cost is the raw cost divided by the yield.
- [ ] Server: made-to-order items take the prepared ingredient from its own batch (oldest first) when a sale completes, same as item 5.
- [ ] Expiry: a prepared batch carries a short "use by" time (for example the same day), and expired batches stop being used and show up for write-off.
- [ ] Admin: a "Prepare a batch" screen (pick the prepared item, enter how much to make, see the raw items it will use), plus a list of today's batches with what is left.
- [ ] Wastage: write off or adjust what is left at close (spoilage, spills), with a reason, so the numbers stay honest.
- [ ] Edge cases to cover: raw item short when preparing, making a batch with a different yield than the recipe says, a batch only part used at close, a prepared item used by several made-to-order items, and decimal quantities.
- [ ] Tests, and a manual QA pass added to `docs/test-plan.md`.

**Decide:** is a prepared batch tracked separately per day, or topped up into one running "custard cream" stock? I'd suggest one batch per preparation, because it gives a clean cost, expiry and write-off for each.

## 7. Super admin module: manage many stores under one business

**Goal:** the business Owner (the "super admin" of one tenant) gets one place to run every store: see them side by side, add or switch off a store, decide who works where, and compare how each is doing, without switching store one at a time.

**Today:** the pieces exist but are scattered. Stores can be created, edited, given GST details and switched on or off from Settings (`StoresSettings.tsx`, `createStore`, `updateStore`). The store switcher shows one store at a time, and every report is for the store you are in. The platform admin pages (`/platform/tenants`) are a different thing: they are for ZenZoo staff across all businesses, not for one business's Owner.

- [ ] Write the plan (`docs/super-admin-plan.md`): who counts as super admin, what the module shows, and the order of work. Settle the open questions below first.
- [ ] Permission: a business-wide "all stores" level that only the Owner has by default, so a Manager of one store can't see the others. Builds on item 1 (a role per store).
- [ ] Admin: a **Stores** overview page listing every store with its status, type, today's sales, stock value and open flags (held sales, owed stock from "Needs attention").
- [ ] Admin: add, edit and switch off a store from this page (reusing the existing store capabilities), with the till pairing and users of each store one click away.
- [ ] Admin: a combined view across all stores, with a store filter on the dashboard and on sales, purchases, stock and expense reports (all stores, or a chosen few).
- [ ] Admin: who works where, listing every user with their store and role, and editing it in one place (builds on item 1).
- [ ] Server: reads that add up across stores for the Owner only, always inside the one tenant, and tested so no store outside the business can ever appear.
- [ ] Server: record who added, edited or switched off a store and when.
- [ ] Edge cases to cover: the last active store can't be switched off, a store with open sales or stock on hand, a store with paired tills, and one store's GST or currency differing from another's in a combined total.
- [ ] Tests, and a manual QA pass added to `docs/test-plan.md`.

**Decide:** (1) Is "super admin" the business Owner only, or a separate role the Owner can give out? (2) Should stock move between stores (transfers) be part of this module or come later? The design notes list transfers as a future addition. (3) Do combined reports show one total when stores use different GST or currencies, or keep them separate?

## 8. Daily selling limit per item (items that need prep)

Added 24 Dec 2026. Plan agreed in outline; nothing built.

**Goal:** set the most of an item a store can sell in a day (for example 20 custard cream slices), because it has to be prepared. Billing shows what is left and stops at the limit, even when the till is offline.

**Today:** there is no limit. Stocked items stop at the stock on hand in Admin; made-to-order items are never counted. The till app doesn't know stock or what sold today.

**Rules:**

- The limit is optional: empty means no limit. Items belong to one store, so the limit is per store. Written here as one limit per size (variant); see Decide.
- What is left = the limit minus what sold today, worked out from the sales themselves, with no separate counter to drift.
- A day runs from the shop's midnight to the next.
- Returns and cancelled sales don't free up a portion, as the food was already prepared. Raise the limit if more is made.
- It is separate from stock: a stocked item needs both stock and limit left.
- One till per store for now. A second till could go over the limit while offline.

**Steps:**

- [ ] Data: an optional daily limit on the variant and a new "over daily limit" sale flag. Additive migration only.
- [ ] Server: `recordSale` (Admin Point of Sale) refuses a sale over the limit, checked under a lock so two people can't both sell the last one. `lockItems` covers only stocked items today, so made-to-order items with a limit need it too.
- [ ] Server: `recordTillSale` (till uploads) never refuses for this, as the customer has already paid. It saves the sale and flags it. Count by when the sale was made, not when it was uploaded.
- [ ] Admin Catalogue: set, change and clear the limit.
- [ ] Admin Point of Sale: show "5 left" or "Sold out today", and block at the limit.
- [ ] Admin Sales: wording for the new flag in "Needs attention".
- [ ] Till sync: send the limit with each variant, and today's sold count so a reinstalled till starts right.
- [ ] Till app storage: a count per item per day, saved together with the sale (new local database version).
- [ ] Till app Billing: show what is left and block at the limit, when an item is added and again at payment, as two open bills could both want the last one.
- [ ] Release a new till app version. Older versions ignore limits.
- [ ] Edge cases to cover: offline all day, a bill open across midnight, a wrong tablet clock, two open bills, a limit lowered below what has already sold, late uploads, a reinstalled till with sales not yet uploaded, and decimal quantities.
- [ ] Tests, and a manual QA pass added to `docs/test-plan.md`.

**Decide:** one limit per size, or one shared by every size of a product? Sharing fits better if Large and Small come from the same prepared batch. Settle this first, because it changes how the limit is stored. Item 6 (prepared batches) overlaps: once a prepared batch is counted as stock, it can run out by itself, so check whether both are needed.

## 9. Printed kitchen ticket when the internet is down

Added 26 Dec 2026. Tables themselves: not planned in detail, nothing built. Taking orders on several tablets and paying at one counter is built: [table-orders.md](table-orders.md). Still to come there: a PIN for each waiter. The rest of kitchen orders is built: [kitchen-orders.md](kitchen-orders.md).

**Goal:** when a till can't reach the server, the cashier is told so and can print the order on paper for the kitchen, so cooking doesn't stop.

**Today:** "Send to kitchen" works offline, but the order waits on the till and reaches the kitchen screen only when the internet is back. The till can already print receipts.

- [ ] Agree the plan: the logic, and an image of the warning and the ticket before any code.
- [ ] Till: warn that orders aren't reaching the kitchen.
- [ ] Till: print a kitchen ticket with the bill's name, order number, time, dishes and quantities. No prices.
- [ ] Edge cases to cover: the order also shows on the kitchen screen when the internet returns, so it must not be cooked twice; a dish cancelled after printing; printing the same ticket again, marked as a copy; the printer is off or out of paper.
- [ ] Tests, and a check on a real tablet and printer. Needs a new till app version.

**Decide:** (1) Does it print by itself during an outage, or only when the cashier taps Print? (2) Does it use the receipt printer at the counter, or a printer in the kitchen? (3) With two kitchens, one ticket or one for each?

## 10. Subscription management

Added 26 Dec 2026. Not planned in detail; nothing built.

**Goal:** businesses pay to use ZenZoo. ZenZoo staff can see each business's plan, when it ends and whether it is paid, and the business Owner can see their own.

**Today:** a business has a status (`trial`, `active`, `suspended`, `archived`) and ZenZoo staff can list businesses under `/platform/tenants`. There are no plans, prices, end dates or payments, and nothing in the server stops a suspended business from signing in.

- [ ] Write the plan (`docs/subscription-plan.md`) once the decisions below are made.
- [ ] Data: plans, and each business's subscription (plan, start, end, payments). Kept apart from the business's status, as `docs/db-design.md` already decided.
- [ ] Platform pages: see and change a business's plan, trial and end date.
- [ ] Admin: the Owner sees their plan, renewal date and past payments.
- [ ] Take the payments, by hand first or through a payment provider (see Decide).
- [ ] Reminders before a plan ends, and what happens after it ends.
- [ ] Edge cases to cover: a plan ends in the middle of a working day, a till that is offline when it ends (sales already made must always upload), a failed or late payment, and changing plan partway through.
- [ ] Tests, and a manual QA pass added to `docs/test-plan.md`.

**Decide:** (1) What are the plans and prices, and is it charged per business, per store or per till? (2) How long is the trial? (3) After it ends, what stops working, and after how many days? (4) Paid by hand (UPI or bank, marked by ZenZoo staff) or charged automatically?

## 11. Website for ZenZoo

Added 26 Dec 2026. Not planned in detail; nothing built.

**Goal:** a public website that explains ZenZoo to shop owners and gives them a way to get started.

**Today:** there is none. The server only serves Admin and the API, and new businesses are added by ZenZoo staff.

- [ ] Agree the pages, the words and the design before any code. Start with home, features, pricing and contact.
- [ ] Privacy policy and terms pages. The words need a legal check.
- [ ] Choose how it is built and hosted, separate from Admin, so a website change can't affect a shop.
- [ ] Build it, with search and sharing details, and check it on phones.
- [ ] Put it live on the ZenZoo domain with HTTPS.

**Decide:** (1) What should a visitor do: ask for a demo, or sign up alone? Signing up alone needs new work and fits with item 10. (2) Who writes the content, and in which languages?

## 12. Tables and table orders

Added 26 Dec 2026. Not planned in detail; nothing built.

**Goal:** set up a store's tables once, then open an order by tapping a table on the till instead of typing its name.

**Today:** the till can keep several open bills, and staff can name one "Table 4" by hand. That name goes to the kitchen screen. Tables themselves don't exist anywhere, and each till only knows its own open bills. The till has an unused design for orders customers place by scanning a QR code (`apps/pos/features/billing/qrOrders.ts`).

- [ ] Write the plan (`docs/tables-plan.md`), with an image of the table screen before any code.
- [ ] Data: tables that belong to a store (name, and an area such as "Garden" if wanted).
- [ ] Admin: add, rename, reorder and switch off tables.
- [ ] Till sync: send the tables to the till, so they work offline.
- [ ] Till: a table view showing which are free and which have an open bill. Tapping one opens its bill, and the kitchen ticket carries the table's name.
- [ ] Till: move a bill to another table.
- [ ] Edge cases to cover: two bills on one table, a table switched off while it has an open bill, takeaway bills with no table, and two tills using the same table.
- [ ] Tests, and a manual QA pass added to `docs/test-plan.md`. Needs a new till app version.

**Decide:** (1) Do only staff take table orders, or can customers order by scanning a QR code on the table? QR ordering is much bigger, so it should come after the staff part. (2) Must two tills see the same table's bill? If so, open bills have to be shared through the server, which they aren't today.

## 13. The till app updates itself

Added 26 Dec 2026. Not planned in detail; nothing built.

**Goal:** when we release a new version, every till and kitchen tablet gets it without anyone sending and installing an APK by hand.

**Today:** a new APK is shared and installed by hand. The app has Expo Updates in it (`expo-updates`, and channels in `eas.json`), but `app.json` has no `updates` address, so it receives nothing yet. Problem 15 in [pos-crash-test-findings.md](pos-crash-test-findings.md) covers the same gap. We also can't see which version a tablet runs.

**Two kinds of update:**

| | Screens and logic (most changes) | Native parts (printer, sound, permissions) |
|---|---|---|
| Sent as | A small download inside the app | A whole new app version |
| Best way | Expo Updates | Google Play, which updates apps by itself |
| Without that | - | The app downloads the APK, and someone at the shop taps Install |

Android doesn't let an ordinary app replace itself silently. Only a store such as Google Play, or a company-managed tablet, can do that.

**Part 1: screens and logic**

- [ ] Finish the Expo Updates set-up (`eas update:configure`) and release one APK with it. That APK is the last one needed for this kind of change.
- [ ] Download in the background and apply at a quiet moment, never while a bill or payment is being worked on.
- [ ] Release to our own test tablet first, then to shops, with a tried way to go back to the previous version.

**Part 2: whole app versions**

- [ ] Put the app on Google Play (see Decide): developer account, listing, privacy policy (item 11), and the app bundle Google Play needs instead of an APK.
- [ ] Work out how tablets with today's APK move over. If the signing key differs, the app must be removed first, which deletes sales not sent yet, so it must never happen before they are uploaded.
- [ ] Check Google's developer verification rules, which also cover apps installed outside Google Play and are due to go worldwide in 2027.

**Both parts**

- [ ] The till sends its version to the server, and Admin shows it for each tablet under POS devices.
- [ ] The server can say "this version is too old". The app then asks for the update, and sales already made still upload.
- [ ] Edge cases to cover: the internet drops halfway, a tablet that was offline for weeks, a full tablet, an update that crashes on opening, unsent sales and open bills kept through the update, and a server newer than the app.
- [ ] Tests, and a check on a real tablet: update it with an open bill and an unsent sale on it.

**Decide:** (1) Google Play for whole versions (suggested), or keep APKs with a tap to install? (2) Does an update wait for the next time the app opens, or show "Update ready" for the cashier to tap? (3) Who may see the app on Google Play: anyone, or only shops we invite?

## Later

- [ ] Batch scanning on the tablet till app (needs batch codes in the sync).
- [ ] A selling price or expiry date per batch.
