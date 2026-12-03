# POS billing and upload: work chunks

Status: **nothing here is approved yet.** Each chunk is discussed on its own, its full logic is written and read, and only then is it built. "Proposed" answers are suggestions to accept or change.

Background: [offline-pos-plan.md](offline-pos-plan.md), [offline-pos-edge-cases.md](offline-pos-edge-cases.md). The code facts below were checked on 24-29 Nov 2026; re-check them before relying on them.

## How to use

For each chunk, paste into the side chat:

1. The **common instructions** below.
2. That chunk's section.
3. The **Settled** answers from earlier chunks (copy them from the table at the bottom).

## Common instructions (paste every time)

> We are designing one small chunk of the ZenZoo native POS (apps/pos) and its server (server/api). Read the files listed in the chunk first. Then write the full logic for this chunk only: the data shapes, each step in order, every failure and retry case, what the cashier sees, and the tests that prove it. Ask me the open questions one at a time before assuming answers. Do not write or change any code until I approve the logic. Do not design later chunks; if you find something that belongs to another chunk, note it and move on. Finish with a short "Settled" list of what we decided.

## Order

| # | Chunk | Needs first |
|---|---|---|
| 1 | The sale record (what one sale contains) | - |
| 2 | Receipt numbers | 1 |
| 3 | Customers and payment methods on the till | 1 |
| 4 | Saving a sale on the till | 1, 2 |
| 5 | Completing payment and printing | 3, 4 |
| 6 | Keeping open bills after a restart | 1 |
| 7 | Server: accept one sale from a till | 1, 2 |
| 8 | Server: stock when the shelf says zero | 7 |
| 9 | Server: batch upload endpoint | 7, 8 |
| 10 | Till: the upload worker | 4, 9 |
| 11 | Sales list and reprint on real data | 4, 10 |
| 12 | Credit and pay-later (online only) | 3, 7 |
| 13 | Signing in with no internet | - |
| 14 | Offline limits and protecting unsent sales | 10 |
| 15 | Admin: sales that need attention | 8, 9 |
| 16 | Returns and cancellations | 11 |

A working end-to-end sale needs chunks 1-5 and 7-10.

---

## 1. The sale record

**Goal:** agree exactly what one sale contains, because the till saves it, the printer prints it and the server receives it.

**Read:** `apps/pos/features/billing/usePosBills.ts`, `billing/menu.ts`, `payment/usePayment.ts`, `sales/salesData.ts`, `server/api/src/capabilities/sales/recordSale.ts` and `pricing.ts`, `packages/pricing`.

**Known problems:** there is no sale id (bills are `bill-1`). A line only gets a `variantId` when the item has more than one variant, but the server prices by variant. Payments use method codes (`CASH`); the server needs method ids. Cash handed over and change are not stored on the server.

**Logic to write:** every field and its type (money in paise or rupees on the wire); when the sale id is created and how it survives a retry; snapshots needed for reprint (names, prices); discounts; custom-priced items; a version number so an old queued sale still uploads after an app update.

**Done when:** one example sale is written out in full, with split payment and a discount.

## 2. Receipt numbers

**Goal:** an offline till prints a number that never repeats.

**Read:** `apps/pos/services/local-db/receiptCounter.ts`, `outbox.ts`, `features/receipt/receipt.ts`, `buildReceipt.ts`, the `next_receipt_number` function in the `sales_foundations` migration, `pos_devices` in `prisma/schema.prisma`.

**Known problems:** the till prints from a mock counter (`T1-0015`). `pos_devices` has no prefix. The server always numbers with prefix `A`.

**Open questions:** format (proposed `T1-000123`). Who picks the prefix, and can it change? May numbers have gaps (tax rules)? Do returns have their own series?

**Logic to write:** assigning a prefix, passing it to the till at pairing, taking a number, recovering after a wiped or replaced tablet, re-pairing, a duplicate number reaching the server.

## 3. Customers and payment methods on the till

**Goal:** billing uses the store's real customers and payment methods, also offline.

**Read:** `apps/pos/features/payment/customers.ts`, `paymentOptions.ts`, `CustomerPicker.tsx`, `services/local-db/migrations.ts`, `services/sync/catalogueSync.ts`, `server/api/src/pos/catalogueSync.ts`, `capabilities/reads/listTillCustomers.ts`, `listTillPaymentOptions.ts`.

**Known problems:** both are mock data. The local tables exist but nothing fills them.

**Open questions:** all customers or only recent ones? Can a customer be added offline? How do removed methods leave the till?

**Logic to write:** the pull, change tracking and deletions, store scope (global and local methods), what shows before the first sync.

## 4. Saving a sale on the till

**Goal:** "Complete" stores the sale safely before anything else happens.

**Read:** `apps/pos/services/local-db/database.ts`, `migrations.ts`, `outbox.ts`.

**Known problems:** `saveSaleOffline` is never called. A row is deleted after upload and there is no local sales history. `takeBatch` resets every "sending" row each time it runs.

**Logic to write:** new local history tables, one transaction for number + history + upload queue, the sale's statuses and allowed changes, double taps, a crash at each step, full or broken storage, how long history is kept. Add new migration steps only.

## 5. Completing payment and printing

**Goal:** replace the 700 ms fake save with the real one.

**Read:** `apps/pos/features/payment/PaymentDialog.tsx`, `billing/BillingScreen.tsx`, `receipt/buildReceipt.ts`, `receipt/usePrint.ts`.

**Known problems:** nothing is saved. The receipt takes the current time and a new mock number each time it is built.

**Logic to write:** the order of save, close the bill, print; what happens if saving fails or printing fails; reprint from the saved sale; change shown to the cashier.

## 6. Keeping open bills after a restart

**Goal:** a crash does not lose unfinished bills.

**Read:** `apps/pos/features/billing/usePosBills.ts`, `services/local-db`.

**Open questions:** do drafts survive sign-out or a change of cashier? What if an item's price changed meanwhile?

**Logic to write:** when drafts are written, restored and removed; QR order bills.

## 7. Server: accept one sale from a till

**Goal:** the server records a sale that has already happened, without refusing it for being out of date.

**Read:** `server/api/src/capabilities/sales/recordSale.ts`, `pricing.ts`, `capabilities/actions/createSale.ts`, `pos/requirePosDevice.ts`, `requireTillSession.ts`.

**Known problems:** a changed price throws, the number comes from the server, `source` is always `admin`, and `occurredAt` has no lower limit. Missing: device and staff on the sale, a place for flags, cash handed over.

**Open questions:** does the server keep the till's totals when prices differ (proposed: yes, and flag)? How old may a sale be (proposed: 30 days)? Archived item or removed method: accept and flag?

**Logic to write:** the migration, each check marked reject / accept / accept with flag, who the sale is recorded against, repeat uploads. The admin POS behaviour must not change.

## 8. Server: stock when the shelf says zero

**Goal:** decide what happens to inventory when an offline sale exceeds recorded stock.

**Read:** `takeStock` and `lockItems` in `recordSale.ts`, the stock movement triggers in `prisma/migrations`.

**Open question:** allow and flag (proposed), or hold for a manager?

**Logic to write:** the database change, batch costing with no batch left, how a later purchase settles the shortfall, reports.

## 9. Server: batch upload endpoint

**Goal:** `POST /pos/sales/batch`.

**Read:** `server/api/src/pos/routes.ts`, `rateLimit.ts`, `requirePosDevice.ts`, `app.ts`.

**Open questions:** batch size (proposed 20). A revoked till with queued sales (proposed: refuse and keep on the tablet until admin releases them). The upload cannot depend on the 12-hour PIN session, so how is the cashier's id trusted?

**Logic to write:** request and response, one transaction per sale, the result per sale, size and rate limits, partial failure, a lost reply.

## 10. Till: the upload worker

**Goal:** queued sales reach the server with little traffic.

**Read:** `apps/pos/services/local-db/outbox.ts`, `services/api/client.ts`, `services/sync/`.

**Logic to write:** triggers, one upload at a time, batch size growth and shrink, backoff with random delay, handling each result, app closed mid-upload, revoked device, the "waiting to upload" indicator.

## 11. Sales list and reprint on real data

**Goal:** remove the mock sales.

**Read:** `apps/pos/features/sales/*`, `receipt/buildReceipt.ts`.

**Open questions:** how many days stay on the till? Does it show other tills' sales?

**Logic to write:** local history, waiting and needs-attention badges, filters, reprint with cash change.

## 12. Credit and pay-later (online only)

**Goal:** these work only with a live balance check.

**Read:** the credit section of `recordSale.ts`, `payment/usePayment.ts`.

**Logic to write:** disabled state offline, live balance, saving through the online path, a lost reply (must charge exactly once), receipt numbering shared with offline sales.

## 13. Signing in with no internet

**Goal:** a till restarted while offline can still sell.

**Read:** `server/api/src/pos/tillSignIn.ts`, `apps/pos/features/staff-sign-in/`, `services/api/tillSession.ts`.

**Open questions:** owner-only PIN for the first release (proposed)? How long may a cached sign-in be trusted?

**Logic to write:** what is cached and how it is protected, offline lockout, a changed or removed PIN.

Related, left for later on purpose: parallel requests can get past the server's PIN lockout. This chunk is a natural place to fix it.

## 14. Offline limits and protecting unsent sales

**Goal:** limit the damage from a long outage or a lost tablet.

**Open questions:** warn at 24 hours and stop at 72 (proposed)? May a till with unsent sales be unpaired?

**Logic to write:** limits, wrong clock, warnings before unpair or revoke, queue size reported to admin.

## 15. Admin: sales that need attention

**Goal:** a manager sees and resolves flagged and refused sales.

**Logic to write:** the list, each flag type and the action that clears it, permissions.

## 16. Returns and cancellations

**Goal:** real returns and cancels from the till.

**Read:** `apps/pos/features/sales/ReturnPanel.tsx`, `salesStore.ts`, `server/api/src/capabilities/sales/recordReturn.ts`, `recordVoid.ts`.

**Open questions:** blocked until the sale has uploaded (proposed)? Online only?

## Parked

- Held payment for the next bill (after chunk 12, if wanted).
- Switching variants on or off from the till (the server route does not exist).

---

## Settled (fill in after each chunk)

| Chunk | What was decided | Logic approved | Built |
|---|---|---|---|
| 1 | | | |
| 2 | | | |
| 3 | | | |
| 4 | | | |
| 5 | | | |
| 6 | | | |
| 7 | | | |
| 8 | | | |
| 9 | | | |
| 10 | | | |
| 11 | | | |
| 12 | | | |
| 13 | | | |
| 14 | | | |
| 15 | | | |
| 16 | | | |
