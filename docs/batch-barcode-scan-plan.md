# Scan a batch barcode at the admin POS

13 Dec 2026. Plan only, nothing built. Open questions are at the end.

## What we want

Every batch has its own barcode. At **Point of sale**, scanning that barcode, or typing it into the search box and pressing Enter, puts **that exact batch** in the cart. When the sale is saved, the stock comes out of that batch, at that batch's cost, and not oldest-first.

## Today

| Piece | What it does now | File |
|---|---|---|
| Batch barcode | Every new batch gets a unique code such as `BMJ3K2A9F1C2D`, from a purchase delivery, opening stock or a sale return. It's unique across the whole business (`inventory_batches_tenant_barcode_unique`). | `server/api/src/capabilities/purchases/barcode.ts` |
| Batch label | **Bug:** "Print barcode label" draws EAN-13 only, and `ean13Svg` returns nothing for a code that isn't 13 digits. Every batch code starts with `B`, so **printed labels have no bars** and nothing can be scanned. | `apps/admin/features/stocks/barcode.ts` |
| POS search | On Enter, an exact **SKU** match is added. Otherwise the highlighted result is. Batch barcodes are never checked. | `PosSearch.tsx`, `PosProductGrid.tsx`, `searchUnits` in `features/sales/sales.ts` |
| Cart | One line per variant, keyed by `sku` (the variant id). There's no batch on a line. | `CartLine` in `features/sales/sales.ts`, `usePosSale.ts` |
| Saving a sale | Lines carry `variantId` only. `takeStock` takes stock **oldest batch first**. | `server/api/src/capabilities/sales/stock.ts`, `recordSale.ts`, `pricing.ts` |
| Till item list | Stock and cost are per variant: `onHand` across all batches, plus `nextUnitCost` (oldest batch). | `server/api/src/capabilities/reads/listTillItems.ts` |

The database already supports this. `sale_item_batches` records which batch each sold unit came from, and a sale can have two lines for the same variant. So **no migration is needed**.

## Build steps

### 1. Make labels scannable (blocker)

- Add **Code 128** drawing next to EAN-13 in `features/stocks/barcode.ts`. Code 128 handles letters and digits, and every USB scanner reads it.
- `printBarcodeLabel` uses EAN-13 when the code is 13 digits and Code 128 for everything else.
- Unit test: encode a known code and compare it with a reference pattern, including the check character.
- Labels already printed have no bars and have to be printed again. Release note: "Reprint batch labels".

### 2. Server: find a batch by its barcode

New read capability `findSaleBatch` (`GET /till/batch?storeId=&code=`), permission `pos:view`:

- Normalise the code: trim it and make it upper case.
- Look it up across the business, so we can say *why* it can't be sold.
- Return one of these:
  - `found`: batch id, barcode, `availableQuantity`, `unitCost`, `receivedAt`, plus the variant's till item (the same shape as `TillItemDto`, so the cart line is built the same way).
  - `other_store`: the batch belongs to another store (give its name only if the user can access that store).
  - `item_off`: the product is switched off, archived or not sellable, or the variant is inactive.
  - `not_found`.
- The batch's `available_quantity` can be 0. Send it anyway: the POS decides what to show.

Why a lookup and not batch codes inside `listTillItems`: a store can hold thousands of batches, and the lookup always sees live stock. One round trip per scan is fast enough.

### 3. Server: sell from a named batch

- `SaleLineInput` gets an optional `batchId`. Old payloads still work, including held and offline sales from the till app.
- `priceSale` checks each `batchId` belongs to this tenant, this store and the line's `variantId`. If it doesn't: "That batch isn't part of this item."
- `takeStock` gets an optional `batchId`. When it's set, stock comes only from that batch. If the batch is short: `ConflictError("Only 2 left in batch BMJ3…")` (see open question 1).
- **Order matters:** for each variant, take stock for the batch lines first, then the "any batch" lines oldest-first from what's left. Otherwise an "any batch" line could empty the batch that was scanned. `lockItems` already locks per variant, so two tills scanning the last unit of a batch queue up correctly.
- Sale lines are still priced from the variant (batches have no selling price). Profit is right automatically, because cost comes from `sale_item_batches`.
- `previewSale` takes the same input, so the till's preview matches.

### 4. Admin POS: the cart understands batches

`CartLine` and `SellableUnit` get:

- `batchId?: string` and `batchCode?: string`.
- `key`: `variantId` for an "any batch" line, `variantId:batchId` for a batch line. **Every** place that uses `line.sku` as a key switches to `key`: `inCart`, `changeLine`, `removeLine`, `addToCart`, `describeChanges`, the reload after a conflict, and React keys in `PosLines` / `PosCartPanel`.
- A batch line uses that batch's own stock as `stock`, and its own cost as `unitCost` (a better profit preview).
- "Any batch" lines are capped at the variant's on-hand stock **minus** what the batch lines of that variant already hold.
- The line shows the batch under the name: `Batch BMJ3K2A9 · 4 left`.
- `createSale` sends `batchId`. The retry-safe `attempt` key already includes the whole order, so a change of batch gets a new sale id.

### 5. Admin POS: scanning and typing

One shared function `resolveCode(code)` for both layouts (`PosSearch` and `PosProductGrid`), so they behave the same:

1. If the code is an exact **SKU** of a loaded unit, add the "any batch" line straight away, as today (no network).
2. Otherwise, if it looks like a code (no spaces, at least 6 characters), call `findSaleBatch`. If found, add or bump the batch line.
3. Otherwise, fall back to the highlighted search result, as today.

The search dropdown also shows a **"Batch BMJ3… of Dog food 5 kg · 4 left"** row when the typed text exactly matches a batch, so clicking works too, not just Enter.

**Scans that land outside the search box.** A scanner "types" into whatever has focus. If that's the quantity or discount box of a cart line, today the code ends up in that box. Add a page-level scan catcher (web version of `apps/pos/features/billing/ScanCatcher.tsx`): keystrokes arriving under about 30 ms apart and ending in Enter count as a scan. They are taken out of the focused box and sent to `resolveCode`. It's off while the checkout or payment popup is open.

**Scans in a row.** Scans are queued and handled in order, so a second scan during a slow lookup is neither lost nor reordered.

## Edge cases

| # | Situation | What happens |
|---|---|---|
| 1 | Same batch scanned again | +1 on that line, up to the batch's stock. At the limit: "Only 4 left in batch BMJ3…". |
| 2 | Another batch of the same item scanned | A separate line, so the bill and stock show each batch. |
| 3 | Item added by search or tile, then a batch of it scanned | Two lines: "any batch" and the batch line. The "any batch" cap goes down by the batch line's quantity. |
| 4 | Batch has 0 left in the system (the item is in the customer's hand, so the count is wrong) | Message: "Batch BMJ3… shows none left." Button: **Add from other stock** adds an "any batch" line if the item has stock elsewhere. See open question 1. |
| 5 | Batch belongs to another store | "This batch is stocked at Anna Nagar, not here. Transfer it first." Nothing is added. |
| 6 | Product switched off, archived, not sellable, or variant inactive | Same message as a SKU scan today: "Dog food 5 kg is switched off." |
| 7 | Unknown code | "No item or batch with code BMJ3…". The box is cleared and keeps focus, ready for the next scan. |
| 8 | Code typed in lower case or with spaces around it | Normalised before lookup (codes are stored upper case). |
| 9 | A SKU and a batch barcode are the same text | SKU wins, as today. Batch codes all start with `B` plus 12 characters, so this only happens if someone types a SKU like that. Optional: block such SKUs on save. |
| 10 | Weighed or decimal item (kg) | The first scan adds 1, or the whole remainder of the batch when it's less than 1 (same rule as today). The cashier edits the weight on the line. |
| 11 | Made-to-order or service item | These have no batches. A batch code can never point to one. |
| 12 | Returned goods | A return makes a **new** batch with a new code, but the item still carries its old label, so scanning it finds the old batch (often 0 left). Case 4 covers this. Better: show a **Print label** button on the return screen for the new batch. |
| 13 | Price changed after the label was printed | The till charges the current variant price, as with SKU scans. The label price isn't used. |
| 14 | Two tills sell the last unit of one batch at once | The second one gets the conflict. The cart reloads: the batch line is capped to what's left, or the case 4 message shows if nothing is left. |
| 15 | Conflict reload after "prices or stock changed" | Reloads variants as today **and** re-checks each batch line (a `findSaleBatch` call per batch line, or a small batch-stock read that takes several ids). Lines are matched by `key`, not `sku`. |
| 16 | Lookup fails (network) | "Couldn't look up BMJ3…. Try again." The code stays in the box so Enter retries. |
| 17 | Scan while the sale-complete banner or checkout is open | The banner doesn't block scans: the next sale starts. Checkout ignores scans (the catcher is off). |
| 18 | Scanner sends Tab, not Enter | Not handled. Setup note: set the scanner to send Enter after each code. |

## Tests

- **Pricing / server:** a batch line takes only from that batch; a short batch gives a conflict; a batch from another variant or store is refused; batch lines are taken before "any batch" lines; `sale_item_batches` and profit use that batch's cost; old payloads without `batchId` still save.
- **Admin unit:** `resolveCode` order (SKU, then batch, then search); cart keys; caps for "any batch" next to batch lines; conflict reload matches by key.
- **Code 128:** a known code draws the known pattern.
- **Manual QA** (add to `docs/test-plan.md`): print a label, scan it with a USB scanner, sell it, check the batch's stock dropped on the stock page; plus edge cases 1, 3, 4, 5, 12 and 14.

## Out of scope (later)

- The tablet till app (`apps/pos`) matches SKU only and works offline from its synced catalogue. Batch scanning there needs batch codes in the sync, so it's a separate piece of work.
- A selling price or MRP per batch.
- An expiry date per batch, which would make picking a batch matter for food and medicine.
- Showing the batch code on the printed bill and on the sale detail page.

## Open questions

1. **Batch shows 0 or too few left, but the item is in hand.** Should we (a) refuse and offer **Add from other stock** (recommended: the books stay right and the cashier sees the problem), or (b) silently sell from other batches?
2. **Label reprint.** Fix to Code 128 now and ask stores to reprint? Or also add "Print labels for this delivery" on the purchase receive screen?
3. **Batch codes on the bill.** Should a printed bill show which batch each line came from, or only the sale detail screen?
