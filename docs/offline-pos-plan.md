# Offline POS plan (native till, `apps/pos`)

Status: **planning draft, nothing built.** Written 2026-11-20 for review. Every "Decision" box needs an answer before the matching phase starts.

Scope reminder (from earlier agreement): only the native POS app works offline. The admin web POS stays online-only.

---

## 1. Goal, in plain words

1. A sale at the counter is **saved on the tablet instantly**. Billing never waits for the network.
2. The tablet **uploads sales to the server in the background**, one by one or in batches, at a pace the connection and the server can handle.
3. The server stays **lightly loaded**: few requests, small payloads, no polling storms, no full re-downloads.
4. Nothing is lost, nothing is counted twice, and anything odd is **shown to a manager**, never silently dropped.

A lag of 30-40 seconds between tills is acceptable (agreed 2026-10-15).

## 2. Design principles

| # | Principle | Why |
|---|---|---|
| P1 | **A completed offline sale is final.** The customer has paid and left; the server records it and flags differences instead of rejecting it. | Rejecting a sale after the fact leaves a real-world sale with no record. |
| P2 | **Money that depends on shared live state is online-only.** Store credit and pay-later need a live server check. | Two tills could spend the same credit offline. |
| P3 | **Every upload is safe to repeat.** The till supplies the sale's id; the server returns the saved sale on a repeat. | Dropped replies are normal on bad networks. |
| P4 | **The till never asks for more than it needs.** Incremental pull by cursor, compressed, paged. | Keeps server traffic optimised (your stated goal). |
| P5 | **Server is the source of truth; the till is a cache plus an outbox.** | One place to fix mistakes. |
| P6 | **No silent failure.** Rejected, flagged or stuck sales are visible on the till and in admin. | Trust in the numbers. |

## 3. What already exists (checked in the code)

| Piece | State |
|---|---|
| `createSale` is idempotent on the till-supplied sale `id` (P2002 handling returns the saved sale) | Done, `capabilities/actions/createSale.ts` |
| `occurredAt` accepted, rejected if more than 1 hour in the future | Done, `capabilities/sales/recordSale.ts` |
| Shared pricing maths (`@zenzoo/pricing`, integer paise) | Done |
| Sale number unique per `(tenant, store, sale_number)` | Done (`idx_sales_tenant_store_number_unique`) |
| `receipt_counters` per `(tenant, store, prefix)` and `next_receipt_number()` | Done, but **server allocates the number** at save time |
| Device pairing, tokens, refresh rotation, `requirePosDevice` | Server done (one open bug: `/pos/me`), POS app still a mock |
| `expo-sqlite` dependency in `apps/pos/package.json` | Present; `services/local-db` and `services/sync` are empty interfaces |
| PIN sign-in on the server | Not built (POS screen is a mock) |
| Device-scoped data and sales endpoints | Not built |

## 4. Where today's server rules conflict with offline

These are the heart of the plan. Each is a place where the current online logic would **reject** a sale that has already happened.

### 4.1 Receipt number allocated by the server
`recordSale` calls `next_receipt_number(tenant, store, prefix)` at save time. An offline till must print a number **before** the server is reachable.

**Proposal:** each device gets its own prefix (e.g. `T1`, `T2`). The till keeps a local counter and prints `T1-000123`. The server stores the number the till sent, verbatim. Collisions are impossible because the prefix is unique per store.

Needed changes: a `prefix` column on `pos_devices` (unique per store, assigned at creation, editable in admin until the first sale); `recordSale` accepts a till-supplied `saleNumber` when the source is a till; the unique index already protects against duplicates. This also answers the earlier "receipt prefix" question from the pairing screen (`receiptPrefix: "T1"`).

Edge case: tablet storage wiped or replaced. The counter would restart. Mitigation: on pairing and after each sync the server returns the highest number it has seen for that device, and the till continues from `max(local, server)`.

> **Decision D1:** receipt format `T1-000123` (prefix, dash, zero-padded counter)? Or another format?

### 4.2 "Total the cashier saw" check (`expectedTotal`)
Online, the server re-prices the cart and refuses the sale if its total differs from what the cashier saw. Offline, the till priced from cached prices that may be stale, so a mismatch is **expected**, not an error.

**Proposal:** for till-source sales, the server accepts the till's figures and stores a `flags` entry (`price_differs`) with both totals. Pricing maths stays in `@zenzoo/pricing`, so the server still verifies the arithmetic is internally consistent (lines sum to the total).

### 4.3 Out-of-stock rejection and the no-negative-stock rule
Today `recordSale` throws "Only N left" and the database refuses stock below zero. An offline sale of goods already handed over would be rejected.

Options:
- **A (recommended): allow and flag.** Permit negative stock for till uploads, mark the sale `stock_shortfall`, and show it in a "needs attention" list so the manager corrects stock (late purchase entry, miscount). Reality has already happened; the system follows it.
- **B: hold for review.** Park the sale in a pending state without stock movement until a manager approves. Safer for the books, but a sale then exists on the till and not in reports until approved.

Option A needs a database change (the negative-stock constraint is enforced by the stock-movement trigger) and care for the batch costing (oldest-batch-first) when there is no batch to take from: record a movement with a "shortfall" marker and no batch.

> **Decision D2:** A (allow and flag) or B (hold for review)?

### 4.4 Product archived or switched off while the till was offline
The till still sells it. Server rule: accept (P1), flag `item_inactive`.

### 4.5 Customer credit and pay-later: online only (your rule)
- Offline: the **store credit** and **pay later / on account** options are greyed out with "Needs internet". Cash, card and UPI still work. A named customer can still be attached to a fully-paid sale.
- Online: before taking the payment the till asks the server for the live balance and limit, and the server deducts in the **same transaction** that saves the sale. If the server does not answer within a few seconds the option stays blocked. The till never guesses.
- Related actions that also need a live connection: receiving a customer payment toward dues (`receiveCustomerPayment`), refunds that go to store credit (returns).
- Consequence: no "credit went missing" flag is needed for offline uploads.

Implementation note: because these sales go through the live path, they are **never put in the outbox**. They use the normal online `createSale`-style call, with the till actor.

### 4.6 Staff or device revoked while offline
- A **revoked device** must not be able to upload. Its queued sales are kept on the tablet in a "contact admin" state; admin can re-pair the device and then release them. (Decision D4.)
- A **staff PIN removed/disabled**: the sale was made while the person was valid on the till. Accept and flag `staff_inactive`.

> **Decision D4:** when a revoked device uploads queued sales, accept them (flag) or refuse and keep on the tablet?  Recommendation: refuse with a clear message, and let admin explicitly release them after re-pairing, so a stolen tablet cannot dump fake sales.

### 4.7 Wrong tablet clock
Keep two times: `sold_at` (till's claim) and `created_at` (server received). Reject only absurd values (older than e.g. 30 days or more than 1 hour in the future). Flag `clock_skew` when claim and receipt differ by more than a threshold after upload. Order within a store by `sold_at`, tie-break on till sequence number.

### 4.7b Maximum offline time
A hard stop avoids unbounded risk (stale prices, stale permissions).
> **Decision D3:** warn after N hours offline and block new sales after M hours? Suggested: warn at 24 hours, hard stop at 72 hours, configurable per tenant later.

## 5. Architecture

```
POS app (tablet)                                  API server
------------------------------                    ------------------------------
Billing screen
  -> saveSale()  (local transaction)
       sales_local, sale_items_local, outbox      
Sync worker (background)
  push:  outbox -> POST /pos/sales/batch  -------->  per-sale transaction, per-sale result
  pull:  GET /pos/sync/pull?since=cursor  <-------  upserts + deletes + cursor
Local DB (expo-sqlite)
  catalogue cache, customers, payment methods, settings, receipt counter, outbox
```

### 5.1 Local database (`expo-sqlite`, behind `services/local-db`)

Tables (names indicative):
- `outbox` (id = sale id, payload JSON, created_at, attempts, next_attempt_at, status: `queued | sending | saved | review | blocked`, last_error)
- `sales_local` + `sale_items_local` (what the Sales screen shows, including not-yet-uploaded sales)
- Cache tables: `categories`, `sellables`, `variants`, `customers`, `payment_methods`, `payment_accounts`, `store_settings`
- `meta` (sync cursor, receipt counter, device id, last full sync time)

Rules:
- Saving a sale = **one local transaction** writing the sale rows and the outbox row. If the app dies mid-save, either both exist or neither does.
- The sales list merges local unsent sales with server-synced ones; unsent ones show a "waiting to upload" badge.

### 5.2 Push: batch upload

`POST /pos/sales/batch` (device-authenticated, plus the PIN session for attribution)

Request: `{ sales: [ { id, saleNumber, occurredAt, ...same fields as RecordSaleInput, staffId } ] }` (max 20 per request).

Server behaviour:
- Processes sales **in the order sent**, each in its **own transaction**. One bad sale never blocks the rest.
- Returns per sale: `saved | already_saved | saved_with_flags[list] | rejected[reason]`.
- `already_saved` covers retries (P3).
- Total request size capped (e.g. 256 KB) and the whole call rate-limited per device.

Till behaviour (adaptive, to keep traffic low):
- **Trigger:** after a sale is saved (debounced a few seconds so a burst becomes one batch), when the network returns, on app foreground, and on a slow timer (e.g. 60 s) as a safety net.
- **Batch size:** start at 5; double after each fast success (up to 20); halve on a timeout or 5xx.
- **Backoff:** on failure wait 2 s, 4 s, 8 s ... capped at 5 minutes, plus random jitter (so a shop's tills do not retry in lockstep after an outage).
- **Single-flight:** only one upload in progress per till.
- **Fairness:** sales go before pull; pull never blocks selling.
- **Poison sales:** a sale rejected by validation goes to `review`, not retried forever. Network/5xx failures retry; validation failures do not.

### 5.3 Pull: incremental sync

`GET /pos/sync/pull?since=<cursor>` (the design you pasted earlier; summarised):
- Uses `requirePosDevice`; returns only the paired store's data; a till can never ask for another store's rows.
- Entities: categories, sellables with variants, made-to-order items, customers, payment methods (tenant-level), payment accounts (store), store settings (credit on/off, pay-later on/off).
- Response: `upserts` and `deletes` per entity, a new `cursor`, `hasMore` (page of about 500 rows), gzip-compressed.
- **Overlap window:** the cursor steps back about 30 seconds each time, because a row committing late can have an earlier `updated_at` than the cursor. Upserts on the till replace by id, so repeats are harmless.
- **First sync / cursor too old:** returns a full snapshot, in pages.
- **Cadence:** after each successful push, on foreground, and a slow timer (e.g. 60-120 s). Never a tight loop. Use `ETag`/"nothing changed" empty responses to keep cheap polls tiny.

**Deletes (tombstones)**, from the discussion: archive/disable already arrive as status changes. Of the hard deletes only **categories** matter to the till (a category can only be deleted when empty; products are never hard-deleted, made-to-order "delete" is already an archive, units can only be deleted when unused). Options:
1. Small `sync_tombstones` table written only by `deleteCategory` (recommended: tiny change, exact).
2. Turn category delete into an archive (no sync change, but changes admin behaviour).
3. Till compares id lists occasionally (more traffic).

> **Decision D5:** option 1, 2 or 3 for category deletes?

Also needed: an index on `updated_at` per synced table, and `updated_at` reliably maintained (check each table has the trigger).

### 5.4 Who is the actor?

Capabilities expect `{ userId, tenantId }`. A till request has: device (from the token), store (from the device), and a **person** (from the PIN session). Plan: a till session token issued by `POST /pos/sign-in { pin }` (device-authenticated), short-lived and refreshed silently while the till is online; sales store `created_by` = the person and a new `device_id` (and `source = "pos"`). Offline, the till already knows who signed in locally; uploaded sales carry `staffId`.

PIN model (open question from the pairing review): salted hashes cannot be searched by PIN, so a lookup "who has PIN 1234" must check every hash in the store. Options: owner-only PIN for now (schema supports it); staff code + PIN once the employees module exists; or a deterministic keyed hash (HMAC with a server secret) to allow unique PINs and direct lookup, trading some offline-attack resistance.

> **Decision D6:** owner-only PIN for the first release, or staff code + PIN?

## 6. Failure and edge-case matrix

| Situation | Expected behaviour |
|---|---|
| Reply lost after server saved the sale | Retry returns `already_saved`; till marks it saved. |
| Two tills upload at the same time | Per-sale transactions and the store-level stock lock serialise stock; receipt numbers cannot collide (different prefixes). |
| Same sale sent twice at once | Unique id index; second call returns the saved sale. |
| Network flaps mid-batch | Results are per sale; unreceived results are retried; duplicates are harmless. |
| Tablet app killed while saving | Local transaction: sale + outbox row both exist or neither. |
| Tablet app killed while uploading | On restart `sending` rows go back to `queued`. |
| Server down for hours | Backoff to 5-minute spacing; queue grows locally; banner shows queue size. |
| Tablet storage wiped | Unsent sales are lost; mitigation is the offline-time limit, short upload cadence, and a visible "unsent sales" count before logging out/unpairing. |
| Receipt counter lost | Continue from `max(local, server-reported)` for this device prefix. |
| Prices changed while offline | Sale accepted, flagged `price_differs`. |
| Item archived while offline | Sale accepted, flagged `item_inactive`. |
| Stock insufficient at upload | Per D2: accepted with `stock_shortfall` flag (A) or held for review (B). |
| Customer archived while offline | Accept, flag `customer_inactive`; keep the name on the sale. |
| Payment method / account switched off while offline | Accept, flag. |
| Device revoked | Uploads refused; sales stay on tablet (D4). |
| Tablet clock wrong | Flag `clock_skew`; absurd times rejected. |
| Refresh token expired while offline for weeks | Sales stay in outbox; after re-pair the same outbox is released (sale ids stay valid). |
| Two people sign in on the same till offline | Each sale carries its own `staffId`. |
| Upload of a sale from a store the device is no longer paired to | Refused. |

## 7. Flags and the manager's "needs attention" list

New data: a `sale_flags` table (sale_id, kind, detail JSON, created_at, resolved_by, resolved_at). Kinds: `price_differs`, `stock_shortfall`, `item_inactive`, `customer_inactive`, `clock_skew`, `staff_inactive`.

Admin screen (Sales > Needs attention) lists unresolved flags with the sale, till, cashier and the specific difference, with "Mark reviewed" and, for stock shortfall, a link to record the missing stock movement. Settings > POS devices shows per device: last seen, queue size (reported on each sync), oldest unsent sale.

## 8. Till UX states

- Status chip: **Online**, **Offline**, **Syncing**, **N waiting**.
- Sale saved confirmation never mentions the network.
- Credit/pay-later buttons disabled offline with a short reason.
- Warning banner after the offline limit warning time; sales blocked at the hard limit with a clear message.
- Blocking prompt on sign-out/unpair when unsent sales exist.
- Sales list: "waiting to upload" badge on unsent sales; a sale that needs review is marked and explained.
- Returns of a sale that is not yet uploaded: allowed only against uploaded sales (or online); recommendation: block returns of unsent sales to avoid dependency ordering.

## 9. Security

- Raw tokens and the device key live in secure storage (`expo-secure-store`), not AsyncStorage.
- Uploads authenticated by device token; PIN session identifies the person; both checked server-side.
- Stolen tablet: admin revokes (tokens die immediately); queued sales can no longer upload (D4).
- Rate limits: per-device on sync and batch endpoints, in addition to the existing pairing limits.
- Local database: sensitive fields minimised (no password hashes, no full customer history beyond what billing needs); consider SQLCipher-style encryption as a later hardening step.
- Server validates everything in an uploaded sale again (amounts, ids belong to this store, payment methods valid); trust is limited to "the till says this happened".

## 10. Observability

Server logs per batch: device, size, per-sale outcomes, duration. Metrics: batch sizes, rejection rate by reason, flag counts by kind, pull payload size, time from `occurredAt` to server receipt (offline lag). Admin shows these per device in a simple health row.

## 11. Testing plan

Server (no app needed): idempotent repeat of the same sale; two tills same item concurrently; out-of-order batch; flags created correctly; revoked device refused; absurd times rejected; cursor overlap and paging; tombstone delivery; per-device rate limits.
App: airplane-mode scenarios (save 50 sales offline then reconnect), kill app during save/upload, slow network simulation, clock changes, counter recovery.
End to end: two tablets plus the admin POS selling the same item, then reconcile stock and receipt numbers.

## 12. Build order (small steps, each shippable)

1. **Pairing for real** (POS app): secure storage, device key, `/pos/pair`, refresh-on-401, `/pos/me` fix.
2. **PIN sign-in and till actor** (D6).
3. **Server: till sales endpoint**: `pos_devices.prefix`, `source = "pos"`, till-supplied sale number, flags, per-sale results; tested without the app. (D1, D2.)
4. **Local DB + outbox** in the app; billing saves locally; single-sale upload first (no batching).
5. **Batching and adaptive pacing**, backoff, status UI.
6. **Pull sync** (`/pos/sync/pull`), cache tables, tombstones (D5), first-sync snapshot.
7. **Online-only credit/pay-later** wiring (live check endpoint) and offline-time limits (D3).
8. **Admin "Needs attention"** screen and device health row.
9. Hardening: encryption at rest, metrics, load test with several tablets.

Rough relative size: steps 1-2 small, 3 medium, 4-5 large, 6 large, 7 medium, 8 medium.

## 13. Parked items (not part of this plan)

- **Held payment for next bill** (customer pays an amount that is set aside for their next sale). You asked to be reminded when POS work starts; scope to be re-confirmed. It needs the live-credit path from section 4.5 and must be online-only for the same reason.
- Multi-store catalogue copying, franchise/royalty, payment-method scope (see the other saved notes).

## 14. Decisions needed from you

| ID | Question | My recommendation |
|---|---|---|
| D1 | Receipt number format per device | `T1-000123`, prefix unique per store |
| D2 | Out-of-stock on offline sales: allow+flag, or hold for review | Allow and flag |
| D3 | Offline limits | Warn at 24 h, stop at 72 h |
| D4 | Revoked device uploading queued sales | Refuse, keep on tablet, admin releases after re-pair |
| D5 | Category hard-delete in sync | Tombstone only for categories |
| D6 | PIN model for release one | Owner-only PIN first, staff code + PIN with the employees module |
| D7 | Returns of sales not yet uploaded | Block until the sale has uploaded |
| D8 | Max batch size / cadence starting values (20 sales, 60 s timer) | Start there, tune with real traffic |

## 15. Biggest risks

1. **Negative stock** touches core inventory rules and costing; needs careful migration and tests (D2).
2. **Receipt numbering** must never collide or restart; the counter recovery rule matters.
3. **Data loss on the tablet** before upload; mitigated by short upload cadence, the offline limit and sign-out warnings, not eliminated.
4. **Scope creep into a general sync engine.** Keep it to sales up, a fixed set of entities down.
5. **Clock and time-ordering** surprises in reports.
