# Offline POS: edge-case register

Status: **planning draft, nothing built.** Written 2026-11-20. Companion to [offline-pos-plan.md](offline-pos-plan.md) (the architecture). This file lists what can go wrong, how each case should behave, and which cases need a decision from you.

## How to read this

- **ID**: stable reference (e.g. `C-07`). Use it when you reply.
- **Sev** (severity if mishandled): **S1** money or records wrongly lost/duplicated; **S2** wrong numbers a manager must fix; **S3** annoying or cosmetic.
- **Handling**: what the system should do. **Decision** marks items where your answer changes the design.
- Terms: *till* = the paired tablet; *outbox* = the till's queue of sales waiting to upload; *flag* = a note the server attaches to an accepted sale for a manager to review.

Baseline rules (from the plan) these cases rely on:
- **P1** a completed offline sale is final: record it, flag differences, never reject for "the world changed".
- **P2** store credit and pay-later are online-only (live server check).
- **P3** every upload is safe to repeat (till-supplied sale id).
- **P6** nothing fails silently.

---

## A. Saving a sale on the tablet

| ID | Scenario | Sev | Handling |
|---|---|---|---|
| A-01 | App is killed (crash, swipe-away, battery) halfway through saving | S1 | Sale rows and the outbox row are written in **one local transaction**: both exist or neither. The cashier sees the cart again if the save did not finish. |
| A-02 | Cashier taps "Pay" twice | S1 | The sale id is created when the cart is created, not on each tap. The second save hits the same id and is ignored locally; the server would ignore it too (P3). |
| A-03 | Local database is locked by the sync worker while a sale is saved | S2 | Sale saving has priority; use short transactions and WAL mode so reads and the worker do not block a save. A save is never queued behind an upload. |
| A-04 | Tablet storage is full | S1 | Check free space before opening a sale screen; show a blocking warning below a threshold (e.g. 100 MB). A failed local save must show an error and keep the cart, never print a receipt. |
| A-05 | Local database file is corrupted (power loss, OS bug) | S1 | On open, run an integrity check. If it fails: keep the broken file aside, tell the cashier clearly, and re-sync from the server. Unsent sales in a corrupt file are the worst case, so uploads run often and the outbox is kept in its own small table. **Decision D3** (offline limits) bounds exposure. |
| A-06 | Tablet is factory-reset, replaced or the app is reinstalled with unsent sales | S1 | Unsent sales are lost. Mitigations: block sign-out/unpair with unsent sales and show the count; warn admin before revoking a device that last reported a non-empty queue; the device reports its queue size on every sync so admin can see "this tablet had N unsent sales". |
| A-07 | Receipt is printed but the local save then fails | S1 | Always **save first, print second**. A print failure after a successful save never loses the sale; reprint is available. |
| A-08 | Sale saved locally, but the cashier changes their mind immediately | S2 | Allowed to cancel only while the sale is still `queued` and not yet sent: mark cancelled locally and remove it from the outbox, keep a local audit row. Once sent, it must go through a normal void/return. **Decision D7.** |
| A-09 | Very large cart (hundreds of lines) | S3 | Payload size limit per sale (e.g. 200 lines); reject at the till with a clear message instead of failing at upload. |
| A-10 | Cart contains a product the till has never synced (new item added in admin, till offline) | S3 | Not sellable until synced (the till does not know it). If the item can be entered by barcode and is unknown, show "not on this till yet". Never invent a product locally. |
| A-11 | Local schema must change after an app update, with unsent sales in the outbox | S1 | Outbox rows store a **payload version**; migrations never drop or rewrite unsent rows without converting them. A migration that fails must keep the old file and refuse to start rather than wipe the queue. |
| A-12 | Cashier signs out while a sale is half built | S3 | Drafts are held per till and discarded only on explicit action. |

---

## B. Receipt numbers

| ID | Scenario | Sev | Handling |
|---|---|---|---|
| B-01 | Two tills offline in the same store | S1 | Each device has its own prefix (`T1`, `T2`), so numbers never collide. The server unique index `(tenant, store, sale_number)` is the final guard. |
| B-02 | Two devices end up with the same prefix | S1 | Prefix is assigned by the server at device creation and must be unique per store (unique index). Admin can edit only before the first sale. Re-pairing the *same* device keeps its prefix. |
| B-03 | Tablet is wiped/replaced and its counter restarts at 1 | S1 | The server returns the highest number it has seen for that prefix on pairing and on each sync; the till continues from `max(local, server)`. If a new physical tablet takes over an old device, the number continues, not restarts. |
| B-04 | Counter is advanced for a sale that was then cancelled (A-08) | S2 | Numbers may have gaps. Decide whether gaps are acceptable for the shop's invoicing rules. **Decision D9:** are gapless receipt numbers required (tax/invoice rules, N-09 in the requirements)? If yes, cancelled-before-send sales must be recorded as cancelled numbers, not skipped. |
| B-05 | Counter overflows the width (`T1-999999`) | S3 | Width is a minimum, not a maximum; the number keeps growing (`T1-1000000`). Sort numerically, not as text. |
| B-06 | Same number arrives twice with different sale ids | S1 | Unique index rejects the second. The server flags it for review (this indicates a counter bug or cloned tablet) and does not silently renumber. |
| B-07 | Cloned tablet (image restored on a second device, both using one prefix) | S1 | Tokens are per device but a cloned image carries them; reuse detection on refresh tokens would trip and revoke the device when both refresh. Treat as theft: revoke and re-pair, then reconcile numbers. |
| B-08 | Receipt number printed offline, but the server later changes the stored number | S1 | Never. The number printed to the customer is the permanent number. The server stores it verbatim. |
| B-09 | Online sales from the admin web POS use prefix `A` | S3 | Unchanged. The admin and till spaces cannot clash. |
| B-10 | Return/credit-note numbers | S2 | Decide whether returns share the counter or have their own prefix (e.g. `T1-R000012`). **Decision D10.** |

---

## C. Uploading sales (push)

| ID | Scenario | Sev | Handling |
|---|---|---|---|
| C-01 | Server saved the sale but the reply was lost | S1 | Till retries with the same id; the server returns `already_saved`; till marks it saved. No duplicate. |
| C-02 | Two copies of the same sale arrive at once | S1 | Unique id index; the second call re-reads and returns the saved sale (already how `createSale` works). |
| C-03 | Batch of 20, the network dies after 7 are processed | S1 | Results are per sale. The till marks only the sales it got results for; the rest are retried and duplicates are harmless. |
| C-04 | One sale in a batch is invalid | S2 | Only that sale gets a `rejected` result; the others save. The till moves the bad one to `review` and does not retry it. |
| C-05 | Batch arrives out of order across retries or tills | S2 | Server logic must not depend on arrival order. Stock is taken under a per-store lock; receipt numbers are till-supplied; reports order by `sold_at`. |
| C-06 | Server returns 500/503 or is down for hours | S2 | Retry with exponential backoff plus jitter, capped at about 5 minutes; queue grows; banner shows the count. Do not count a 5xx as the sale's fault. |
| C-07 | Server is slow, not down (timeouts) | S2 | Shrink batch size on timeouts so each request does less work; keep a request timeout (e.g. 30 s) so the single-flight worker never hangs forever. |
| C-08 | Server returns 401 on upload | S1 | Try one silent refresh. If refresh also fails, **stop uploading and keep every sale**, show "pair again" without wiping the outbox. After re-pair, the same outbox continues. |
| C-09 | Server returns 403/"device revoked" | S1 | Move all queued sales to `blocked`; show "contact admin". Never delete them. Admin can release them after re-pairing (**D4**). |
| C-10 | Server returns 413 (payload too big) | S3 | Halve the batch; if a single sale is too big, send it alone; if still refused, `review`. |
| C-11 | Server returns 429 (rate limited) | S3 | Honour `Retry-After`; do not count it as a failure for backoff growth beyond the wait. |
| C-12 | Poison sale blocks the queue head | S1 | The outbox is processed per sale with isolation; a rejected sale is parked in `review` and the queue continues. Order is by `occurredAt`, but a parked sale never blocks later ones. |
| C-13 | Sale's references no longer exist on the server (customer hard-deleted? product, payment method) | S1 | Per P1: accept the sale, store the till's snapshot of names and prices on the sale lines, flag the missing reference. Sale lines keep **snapshots** (name, price, tax) so history survives. Hard-deleted references are rare by design (see D5). |
| C-14 | Two tills upload the same item at the same instant | S2 | Stock lock serialises; the later sale may go negative (**D2**), flagged. |
| C-15 | Till uploads from an old app version with an older payload format | S1 | Payload carries a version. The server supports N-1 versions at least. A too-old client gets a clear "update required" response and keeps its outbox. |
| C-16 | Server deploys a breaking change while tills hold old queued sales (days) | S1 | Server accepts old payload versions for a defined window; deploys are backwards compatible for batches. Test with an outbox of old-format sales. |
| C-17 | Clock jump makes batch ordering ambiguous | S3 | Include a monotonic per-till sequence number; order by `(sold_at, sequence)`. |
| C-18 | The same sale is edited locally after being sent (e.g. note added) | S2 | Sent sales are immutable locally. Changes go through a separate server operation (void, return, note) that requires a live connection. |
| C-19 | Upload worker runs in the background and the OS suspends the app | S3 | Uploads run only while the app is active (plus best-effort background fetch). The queue persists; work resumes on foreground. Do not rely on background execution for correctness. |
| C-20 | Many tills in one shop come back online together after an outage | S2 | Jitter on retry, a per-store pacing cap on the server, and batch endpoints that stay cheap under bursts; consider a small server queue if load is high. |
| C-21 | Bulk replay attack (stolen refresh token used to flood fake sales) | S1 | Per-device rate limits; flag volume anomalies (e.g. 500 sales in a minute) for review; revoke on reuse detection. See N-section. |

---

## D. Pulling data (catalogue and settings cache)

| ID | Scenario | Sev | Handling |
|---|---|---|---|
| D-01 | First sync on a new tablet | S3 | Full snapshot in pages; show progress; block selling until the minimum set (products, payment methods) is loaded. |
| D-02 | Pull cursor is too old (till offline for weeks) | S3 | Server answers "full resync required"; the till downloads a snapshot. Outbox is untouched. |
| D-03 | A row commits late with an older `updated_at` than the cursor | S2 | 30-second overlap window and idempotent upserts by id. |
| D-04 | Overlap window is shorter than a long-running transaction | S2 | Choose the window to exceed the longest transaction (tune from logs); long admin operations (bulk price update) should be a single transaction or stamp rows with commit-time-safe values. |
| D-05 | `updated_at` is not maintained on some table | S1 | Audit: every synced table needs a trigger-maintained `updated_at` and an index. A table without it cannot be incrementally synced. |
| D-06 | Page boundary splits rows with the same `updated_at` | S2 | Cursor is `(updated_at, id)`, not just time, so paging never skips or repeats rows. |
| D-07 | Pull is interrupted mid-way | S3 | The cursor only advances after a page is fully applied in one local transaction. |
| D-08 | Variant/price changed while a cart is open | S3 | The cart snapshots price at add-to-cart; a mid-sale pull never changes an open cart. New prices apply to the next sale. |
| D-09 | Product archived while it is in an open cart | S3 | Allow finishing the sale; flag `item_inactive` on upload. |
| D-10 | Category hard-deleted (only empty categories can be) | S3 | Tombstone for categories only (**D5**); a missed one leaves an empty label, never affects a sale. |
| D-11 | Parent record hard-deleted while child rows are cached (should not happen by design) | S2 | Pull applies deletes and upserts in one transaction; orphan rows are removed on the next full resync; the integrity check logs them. |
| D-12 | Store is suspended/archived by admin while the till is open | S1 | The next pull or request returns "store off". The till stops new sales, keeps the outbox, and tells the cashier. Uploads for the already-made sales are accepted (P1) unless the device is revoked. **Decision D11.** |
| D-13 | Tenant is suspended (billing) | S1 | Same as D-12 at tenant level; define whether queued sales still upload. **D11.** |
| D-14 | Settings change (credit on/off, pay-later on/off) while offline | S2 | The till uses its cached value; credit and pay-later stay online-only anyway (P2), and the live check enforces the real setting. |
| D-15 | Pull payload grows large (thousands of products) | S3 | Paging, gzip, ETag "not modified", slow cadence, and a store-level cap on cadence; images are not synced inline. |
| D-16 | Client receives a field it does not know (newer server) | S3 | Ignore unknown fields; schema changes are additive; sync response carries a version and the client reports unsupported versions. |
| D-17 | Cache and server disagree after a bug | S2 | A "re-sync everything" action in settings, and an automatic full resync when the integrity checksum from the server does not match. |
| D-18 | Customers list is large | S3 | Sync only the customers the till needs (recent/active), search online when connected; offline billing for a named customer works only for synced customers. **Decision D12:** how many customers to cache? |

---

## E. Stock and inventory

| ID | Scenario | Sev | Handling |
|---|---|---|---|
| E-01 | Offline sale takes stock below zero because another till sold the last unit | S2 | Per **D2**: allow and flag (recommended) or hold for review. |
| E-02 | Allow-negative requires a batch to cost against, but none exist | S2 | Record a movement marked `shortfall` with unit cost from the last purchase price or zero, and a flag so a manager fixes cost when stock is received. Cost of goods may be provisional. |
| E-03 | Late purchase receipt arrives after the negative sale | S2 | When the receipt is recorded with `occurred_at` earlier than the sale, batch costing must be recomputed or the shortfall resolved against the new batch. Define a "resolve shortfall" operation. |
| E-04 | Stock counted/adjusted in admin while the till holds a stale quantity | S3 | The till shows a cached quantity for guidance only; it must not block a sale offline. Show "stock may be out of date" instead of a hard stop. |
| E-05 | Made-to-order items (no stock) | S3 | Unaffected; no stock movement. |
| E-06 | Item has decimals (weight/volume) and rounding differs between till and server | S1 | Shared pricing package and integer paise; quantities use fixed precision defined once (`allow_decimals` on units). Server re-verifies arithmetic consistency and flags mismatch. |
| E-07 | A transfer between stores is in flight | S3 | Transfers stay online-only; the till does not run them. |
| E-08 | Variant switched off but a stock-taking is in progress | S3 | Out of scope for the till. |
| E-09 | Oldest-batch costing with out-of-order uploads | S2 | Batch consumption must use `sold_at`-consistent ordering, or documented "by arrival" consumption; pick one and state it in reports. **Decision D13.** |
| E-10 | Concurrent upload of two sales for the same last item, both flagged | S2 | Each takes what exists; the second records the shortfall. The flag list shows both. |

---

## F. Pricing, discounts, tax

| ID | Scenario | Sev | Handling |
|---|---|---|---|
| F-01 | Price changed on the server while the till was offline | S2 | Sale accepted at the till's price; flag `price_differs` with both totals. |
| F-02 | Tax rate changed (GST slab) while offline | S1 | The sale stores the **tax snapshot** the customer was charged. The server never recomputes history. Flag when the rate in force at `sold_at` differs. |
| F-03 | Discount rules/limits changed or a discount over the cashier's authority | S2 | The till enforces its cached limits; server flags `discount_exceeds_limit` if the limit applies to that person and was exceeded; no rejection. |
| F-04 | Rounding (paise) differs by line vs. total | S1 | One shared algorithm in `@zenzoo/pricing`; the server re-runs it and flags any disagreement above 1 paisa. |
| F-05 | Coupon or promotion that exists only on the server | S3 | Not supported offline unless synced; promotions are out of scope for now. |
| F-06 | Bill discount reason requirements | S3 | Enforced at the till; the server revalidates presence of the reason. |
| F-07 | Price of zero / negative price from bad data | S2 | Reject at the till (do not allow adding), flag if it arrives. |
| F-08 | Price change in the middle of an upload of an old sale | S3 | No effect: the sale carries its own snapshots. |

---

## G. Payments and accounts

| ID | Scenario | Sev | Handling |
|---|---|---|---|
| G-01 | Split payment (cash + UPI + card) | S2 | Each payment line is stored with its method; the till validates that the sum equals the total before saving. |
| G-02 | UPI/card payment confirmed on the payment terminal but the till loses power before saving | S1 | Save the sale **before** asking for terminal confirmation, as `pending payment`, and mark it paid on confirmation; on restart, the pending sale is recovered and shown for the cashier to resolve. Needs a payment-terminal integration decision. **Decision D14.** |
| G-03 | Card/UPI payment methods require online verification | S2 | Treat electronic payments as the cashier's attestation offline ("customer showed success"); store the reference text; flag for reconciliation against the settlement report. Integrated terminals are out of scope for now. |
| G-04 | Cash drawer balance and payment accounts | S2 | Account balances are computed on the server from uploaded sales; the till never shows an authoritative balance offline. |
| G-05 | Payment method switched off while offline | S3 | Accept, flag. |
| G-06 | Payment account (e.g. cash drawer) archived while offline | S2 | Accept and post to the account; flag. |
| G-07 | Change given in cash on an overpayment | S2 | Sale stores amount tendered and change given; account entries net correctly. |
| G-08 | Tip or round-off lines | S3 | Not supported until specified. |
| G-09 | Partial payment of a sale without a customer account | S1 | Not allowed (needs pay-later, which is online-only). |
| G-10 | Refund of cash for an offline sale not yet uploaded | S1 | Blocked until uploaded (**D7**); instructs the cashier to cancel the unsent sale instead. |

---

## H. Customers, store credit, pay-later (online-only rules)

| ID | Scenario | Sev | Handling |
|---|---|---|---|
| H-01 | Cashier chooses store credit or pay-later offline | S1 | Options are disabled with "Needs internet". Cash/card/UPI proceed. |
| H-02 | Connection drops during the live credit check | S1 | The check and the sale save are one server transaction. If the till gets no reply, it does **not** assume success: it retries the same request with the same sale id (idempotent) and, if still unresolved, tells the cashier to check the sale list before charging again. |
| H-03 | Live check succeeds but the sale reply is lost | S1 | Retry returns `already_saved` with the credit already deducted exactly once (P3). |
| H-04 | Credit limit changed or customer archived between cart open and payment | S2 | The server decides at payment time and answers with the current limit. |
| H-05 | Customer pays dues at the counter while offline | S1 | Blocked (online-only), the till explains. Possible later feature: record a "payment received" offline with a flag; not now. |
| H-06 | Offline sale to a named customer (fully paid) | S3 | Allowed for customers present in the local cache; stored with a customer snapshot. |
| H-07 | Customer is created at the till offline (quick add) | S2 | **Decision D15:** allow offline quick-add (stored locally, uploaded with the sale, deduplicated by phone) or block until online. Recommendation: allow, with a client-generated id and duplicate matching by phone on the server. |
| H-08 | Duplicate customer (same phone) created on two tills offline | S3 | Server merge rule on upload: match by normalised phone; flag the duplicate rather than silently merging history. |
| H-09 | Customer deleted/archived while offline | S3 | Accept, flag `customer_inactive`; sale keeps the customer's snapshot name/phone. |
| H-10 | Held payment (parked feature) | S2 | If revived, it must be online-only like credit. |

---

## I. Returns, voids, edits, refunds

| ID | Scenario | Sev | Handling |
|---|---|---|---|
| I-01 | Return against a sale that is already uploaded, till offline | S1 | Returns are online-only by default (they move money and stock and may credit a customer). **D7** for exceptions. |
| I-02 | Return against a sale made on another till | S2 | Looked up on the server; if offline, the till can show only sales it has downloaded; blocked otherwise. |
| I-03 | Void of a sale that was only queued | S2 | Treated as cancel (A-08): never sent; stays in the audit log locally and is reported to the server as "cancelled before upload" so numbering is accounted for (**D9**). |
| I-04 | Void/return of an uploaded sale | S2 | Online-only; permission-checked by person (PIN session). |
| I-05 | Exchanges (return + new sale) | S2 | Two operations; the new sale can be offline, the return needs the server. Keep the exchange atomic from the cashier's perspective by doing the return first while online. |
| I-06 | Partial return and stock re-entry | S2 | Online-only; follows the current server logic. |
| I-07 | Refund requested after the receipt is lost | S3 | Lookup by number or phone; server-side; online. |
| I-08 | Edit of a completed sale | S1 | Not allowed; use void/return. |

---

## J. Identity: device, tokens, PIN, staff

| ID | Scenario | Sev | Handling |
|---|---|---|---|
| J-01 | Access token expires while offline for hours | S3 | Irrelevant offline; on reconnect, refresh silently and upload. |
| J-02 | Refresh token expires (about 30 days offline) | S2 | Outbox preserved; pairing screen appears; after re-pair the same outbox continues. Admin can see the device re-paired. |
| J-03 | Two refresh requests race (two screens, retries) | S1 | **Single-flight** refresh in the app; the server's retry logic tolerates a lost reply but not parallel use of the same token. |
| J-04 | Refresh token replayed after rotation (copy or bug) | S1 | Already designed: unused replacement pair means retry; used pair means theft, device revoked. The app must never store an old refresh token after a new one is saved (write the new pair atomically). |
| J-05 | New tokens received but the app dies before saving them | S1 | The server's retry window (same code+key at pairing, "unused pair" at refresh) handles this; the app saves tokens before acknowledging in the UI. |
| J-06 | Device revoked while selling | S1 | Next request returns 401/403; the till stops new sales, keeps the outbox (C-09). Decide whether the current open cart may finish (**D4**). |
| J-07 | Wrong PIN attempts | S2 | Lockout counted per device on the **server** while online and locally while offline (cannot be fully enforced offline). Escalating delays; owner unlock. |
| J-08 | PIN shared between staff | S2 | Cannot be detected; admin visibility of "sales per PIN" per day helps; unique PINs per person required once staff PINs exist (**D6**). |
| J-09 | Staff member removed or PIN changed while the till is offline | S2 | The till has a cached list of PIN hashes; it works until the next pull. Sales by a person removed in the meantime are accepted and flagged `staff_inactive`. |
| J-10 | PIN verification offline needs a local hash | S2 | Store PIN hashes locally in secure storage; use a slow hash with a per-person salt. A 4-digit PIN can be brute forced offline if the database file is extracted, so protect the file (OS-level encryption, secure storage, optionally SQLCipher) and limit attempts. |
| J-11 | Owner changes their PIN while a till is offline | S3 | Old PIN keeps working offline until sync; accepted risk, window bounded by D3. |
| J-12 | Till session (signed-in person) timeout | S3 | Auto-lock after inactivity; locking never loses the cart. |
| J-13 | Sale made after the person's permission changed (e.g. removed `pos:edit`) | S2 | Server flags `permission_changed`; accept (P1). |
| J-14 | Device paired to store A is moved to store B | S1 | Not supported: create a new device. Re-pair is the same store only; a store change must wait until the outbox is empty and be a conscious admin action. |
| J-15 | Same physical tablet paired twice (two device records) | S3 | Admin lists show both; revoke the stale one; the device key prevents two tablets sharing one record. |

---

## K. Time and clocks

| ID | Scenario | Sev | Handling |
|---|---|---|---|
| K-01 | Tablet clock is wrong (hours or days) | S2 | Store `sold_at` (till claim) and `received_at` (server). Reject only extremes (older than 30 days or more than 1 hour in future); flag `clock_skew` when they differ by more than a threshold (e.g. 15 min, after accounting for known offline time). |
| K-02 | Clock set far in the future then back | S2 | Detect backward jumps: use a monotonic clock for ordering within a session and record both. |
| K-03 | Timezone change on the tablet (travel, misconfiguration) | S3 | Store UTC; display by the store's timezone, not the device's. |
| K-04 | Daylight saving / end-of-day boundaries | S3 | Business day is defined by the store's timezone and an optional cut-off hour; reports use `sold_at` in that zone. |
| K-05 | Sale straddles midnight (made at 23:58, uploaded next day) | S3 | Belongs to the day of `sold_at`; day-close must tolerate late uploads. |
| K-06 | Day-close/report already run before late uploads arrive | S2 | Reports are recalculated from data; a closed-day summary shows a "late sales added after close" note. **Decision D16:** is there a locked day-close? If so, how are late sales handled? |
| K-07 | Token expiry checks use the tablet's wrong clock | S3 | Expiry is judged by the server; the tablet only treats a 401 as expiry. |

---

## L. Multi-till, multi-store, admin concurrency

| ID | Scenario | Sev | Handling |
|---|---|---|---|
| L-01 | Admin web POS and a till sell the same item | S2 | Same stock lock; both allowed per D2. |
| L-02 | Admin edits a product while a till sells it | S3 | Till uses its snapshot; flags on difference. |
| L-03 | Two tills show different catalogues for up to 30-40 s | S3 | Accepted (agreed). |
| L-04 | Staff limited to certain stores | S2 | A till's data scope is its store, not the person's; person limits apply to admin. Decide whether a person limited to store B may sign in on a till of store A (**D17**, recommendation: no, enforce store access at PIN sign-in). |
| L-05 | Store timezone/currency differ between stores | S3 | Per-store settings synced; amounts stay in integer minor units. |
| L-06 | One tenant with many tills uploading at once | S2 | Per-device and per-tenant rate limits and a bounded batch cost. |
| L-07 | Central admin cancels a sale that the till has not uploaded yet | S2 | Impossible (the server does not know it). It must be handled after upload via void. |
| L-08 | Offline sale references a category/product copied from the main store to a new store | S3 | Copy produces independent rows with new ids; tills sync them like any other data. |

---

## M. App lifecycle and platform

| ID | Scenario | Sev | Handling |
|---|---|---|---|
| M-01 | OS kills the app in the background | S2 | Everything is in SQLite; nothing important lives only in memory. |
| M-02 | App update during a busy day | S2 | Updates (store-managed) are deferred while the outbox is non-empty if possible; migrations (A-11) keep the queue. |
| M-03 | Low battery / device shuts down | S1 | A-01 covers saves; the outbox flushes opportunistically when online; low-battery banner. |
| M-04 | Time-consuming sync starving the UI | S3 | Sync runs off the UI thread with small transactions; prioritise saves. |
| M-05 | Network switches (Wi-Fi to mobile, captive portal) | S3 | "Online" is determined by a successful server call, not by the OS connectivity flag; captive portals return HTML, which the client treats as offline. |
| M-06 | Mobile data costs | S3 | Gzip, small deltas, and an option to sync only on Wi-Fi for catalogue refresh (sales upload is always allowed). |
| M-07 | Web build of the POS (the screenshot earlier was a web preview) | S3 | `expo-sqlite` on web is limited; offline guarantees apply to native tablets only. The web preview uses the in-memory/localStorage fallback and must not be used for real selling. |
| M-08 | Different OS versions/low-end tablets | S3 | Performance budget: saving a sale locally under 100 ms on the lowest supported device. |
| M-09 | Multiple app instances or split-screen | S3 | Single DB connection owner; guard with a lock row. |
| M-10 | Debug builds or Expo Go used in production | S3 | Not supported for stores; documented. |

---

## N. Security, fraud, abuse

| ID | Scenario | Sev | Handling |
|---|---|---|---|
| N-01 | Stolen tablet used to create fake sales offline | S1 | Limited by the offline cap (D3); revoke on theft blocks upload (D4); flagged volume spikes. |
| N-02 | Cashier backdates sales (changes tablet clock) | S2 | `clock_skew` flags; absurd-time rejection; admin sees till time vs received time. |
| N-03 | Cashier creates a sale, takes cash, and cancels it before upload (A-08) | S1 | Local cancellation leaves an audit row that is reported at the next upload; a high cancel count is flagged. Restrict local cancellation to a short window and to managers if needed (**D7**). |
| N-04 | Cashier deletes the app/data to remove sales | S1 | The server cannot know; mitigations are the device reporting its queue size, requiring a manager PIN to unpair/sign-out with unsent sales, and short upload cadence. |
| N-05 | Extracting the SQLite file from a rooted tablet | S2 | Store no secrets in it; keep tokens in secure storage; PIN hashes salted and slow; consider encryption at rest later. |
| N-06 | Replay of an old batch request by an attacker | S1 | Idempotent by sale id: replay returns already-saved. Fake new sales need a valid device token; TLS required. |
| N-07 | Forged sale payload (inflated discounts, wrong store ids) | S1 | The server re-validates every id belongs to the device's store/tenant, rechecks arithmetic, applies permission checks by person. |
| N-08 | Client claims another tenant's ids | S1 | Row-level security plus store scope from the device token, never from the payload. |
| N-09 | Pairing code brute force | S1 | Already rate-limited (code is 40 bits, 15 min life). |
| N-10 | Insider uses another person's PIN | S2 | Not preventable by software; audit per person; PIN-change and lockout rules. |
| N-11 | Excessive logging of sensitive data | S3 | Never log tokens, PINs, or full payment references. |
| N-12 | Tampered local flags (till marks its own sale as "paid") | S1 | The till is untrusted for authorisation; server rules decide what is accepted. |

---

## O. Accounting and reporting consequences

| ID | Scenario | Sev | Handling |
|---|---|---|---|
| O-01 | Reports differ depending on when late sales arrive | S2 | Define "report date = `sold_at`", and show last-sync time per till. A dashboard indicator "N tills have unsent sales" avoids false shortfalls. |
| O-02 | Cash drawer reconciliation at close | S1 | Compare counted cash with server-computed expected cash only after all tills have uploaded; show tills with unsent sales and block final close until they upload or are explicitly waived. |
| O-03 | Gaps in receipt numbers | S2 | See B-04/D9. |
| O-04 | Tax invoice requirements (e.g. GST) and retention | S1 | Receipts offline must carry required fields; the stored sale is the record of the invoice (six-year retention per requirements). Confirm legal requirements for offline-issued invoice numbers (**D9**). |
| O-05 | Provisional cost of goods after negative stock | S2 | Mark margins as provisional until the shortfall is resolved (E-02/E-03). |
| O-06 | Flags unreviewed for weeks | S3 | Dashboard count; optional daily digest; flags never block reports but are surfaced. |
| O-07 | Audit trail of who did what offline | S2 | Each sale records person, device, `sold_at`, `received_at`, app version. |
| O-08 | Data export/GST filing at month end with late sales | S2 | Month lock rules mirror D16. |

---

## P. Printing and receipts

| ID | Scenario | Sev | Handling |
|---|---|---|---|
| P-01 | Printer offline or out of paper | S2 | The sale is saved; printing failure shows a retry and "reprint later". Receipt text is reproducible from the saved sale. |
| P-02 | Reprint of an unsent sale | S3 | Works from local data; marked "duplicate". |
| P-03 | Reprint after server data changed (name/price) | S3 | Uses the sale's own snapshot. |
| P-04 | Receipt shows a "pending upload" status? | S3 | Receipts must not show sync status; the customer copy is final. |
| P-05 | Store name/address/GSTIN changes | S3 | Printed from the sale snapshot where legally relevant, otherwise current settings. |

---

## Q. Operational and admin-side events

| ID | Scenario | Sev | Handling |
|---|---|---|---|
| Q-01 | Admin revokes a device with unsent sales (stolen) | S1 | Show the device's last reported queue size and last-seen before revoking; revocation never deletes data; unsent sales on the stolen tablet are lost to the shop, so the report shows what could be missing. |
| Q-02 | Admin deletes/renames a store payment method used by queued sales | S3 | Payment methods are not hard-deleted; renames do not affect snapshots. |
| Q-03 | Role permissions changed while offline | S2 | See J-09/J-13. |
| Q-04 | Subscription/plan limit reached (number of tills) | S3 | Block pairing, never block uploads from an already paired till. |
| Q-05 | Server maintenance window | S3 | A maintenance response (503 with a message) triggers long backoff; tills keep selling. |
| Q-06 | Database restore/rollback on the server | S1 | If the server loses recent sales, tills that already marked them saved will not resend them. Mitigation: keep the saved local copy for N days after upload (e.g. 14 days) so a recovery tool can re-push by id, and make the batch API return what it has for a range so tills can reconcile. |
| Q-07 | A bug uploads wrong data for a week before detection | S1 | Keeping local sent history (Q-06) allows correction and re-upload with a "corrected" marker; every flag carries app and server version. |
| Q-08 | Support needs a till's state | S3 | A "support bundle" (queue summary, last errors, versions) with no secrets. |

---

## R. Data model and versioning

| ID | Scenario | Sev | Handling |
|---|---|---|---|
| R-01 | New required field added to the sale payload | S1 | Server defaults for old versions; version negotiated per request. |
| R-02 | New flag kinds appear | S3 | Admin UI tolerates unknown kinds. |
| R-03 | Migration of existing data (existing sales have no device id) | S2 | `device_id` nullable; `source` already distinguishes admin from till. |
| R-04 | Sale numbers stored as strings; sorting | S3 | Sort by `sold_at` and numeric suffix, never by the string. |
| R-05 | Unique index on `(store_id, lower(name))` style rules vs. offline-created records (customers) | S3 | Server resolves conflicts on upload with a suggested rename or merge; never rejects the surrounding sale. |
| R-06 | Large `sale_flags` growth | S3 | Archive resolved flags older than a year. |

---

## Top 15 cases to get right first

1. **A-01** atomic local save of sale + outbox.
2. **C-01/C-02/C-03** idempotent, partial-safe uploads.
3. **B-01/B-02/B-03** unique per-device receipt numbers and counter recovery.
4. **H-01/H-02/H-03** credit and pay-later online-only, with exactly-once deduction.
5. **E-01/E-02/E-03** negative stock handling and costing (**D2**).
6. **C-08/C-09/J-06** auth failures and revocation never destroy the outbox.
7. **A-06/N-04** protection against loss of unsent sales (reporting queue size, sign-out guard).
8. **F-01/F-02** price and tax snapshots on every sale.
9. **K-01** clock skew handling.
10. **C-15/C-16/A-11** payload versioning and safe migrations.
11. **D-03/D-06** correct incremental pull cursor with overlap.
12. **I-01/I-03** returns online-only; cancel-before-send accounted.
13. **O-02** close-of-day reconciliation waits for uploads.
14. **J-03/J-04/J-05** token refresh races and atomic token saves.
15. **Q-06/Q-07** keep local sent history for recovery.

## New decisions raised by this register

These add to D1-D8 in the plan.

| ID | Question | Recommendation |
|---|---|---|
| D9 | Must receipt/invoice numbers be gapless? | Confirm legal requirement; if yes, record cancelled numbers instead of skipping. |
| D10 | Do returns share the sale counter or have their own prefix? | Own prefix (`T1-R000012`). |
| D11 | If a store/tenant is suspended, do queued offline sales still upload? | Yes for sales already made; block new sales. |
| D12 | How many customers does a till cache? | Recent/active (e.g. last 90 days) plus online search. |
| D13 | Stock batch costing order for late uploads | By `sold_at` where possible, document the exception. |
| D14 | Payment terminal integration (card/UPI confirmation) | Out of scope now; cashier attestation plus reference, flagged for reconciliation. |
| D15 | Quick-add customer offline | Allow with client-generated id and phone-based matching. |
| D16 | Locked day-close? | Soft close (recalculate, show "late sales" note); no hard lock yet. |
| D17 | May a person limited to store B sign in on store A's till? | No; enforce store access at PIN sign-in. |

(D7: whether to allow cancel-before-send and exceptions for returns of unsent sales; recommendation: cancel allowed only while `queued`, manager PIN required after a short window, returns blocked until uploaded.)

## Suggested test scenarios (derived from the register)

1. Save 200 sales offline across two tills, kill the app at random points, reconnect, verify no duplicates and no losses.
2. Drop the connection after the server commits each of: pairing, refresh, a batch, a credit sale; verify retry outcomes.
3. Run two tills plus the admin POS against the last unit; verify flags and stock.
4. Change prices, tax, a product status and a customer status on the server while a till is offline; verify flags and snapshots.
5. Set the tablet clock to extremes; verify rejection and flags.
6. Revoke a device with a non-empty outbox; verify blocked state and admin release.
7. Upgrade the app with an old-format outbox; verify migration keeps every row.
8. Corrupt the local database; verify detection and recovery.
9. Pull sync with 50,000 products and with late-committing rows; verify cursor correctness.
10. Wipe a tablet and re-pair; verify the receipt counter continues.
11. Replay an old batch and a modified batch; verify idempotency and validation.
12. Load test: ten tablets reconnecting at the same moment after an outage.
