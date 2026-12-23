# Stock: fixes, chunk by chunk

From the stock check on 23 Dec 2026. Build one chunk, check it, stop. Nothing here is committed until asked.

## Rules agreed

- **Fix the count is per batch.** You choose the batch, and the form shows that batch going from its old count to the new one. Only the hint text is misleading ("I counted the shelf"), so only the words change.
- **A new batch must have a cost, at least ₹1.** This applies everywhere a batch starts by hand: Add stock (new batch), opening stock on a new product, and opening stock on a new variant. The box is pre-filled with the cost of the item's most recent batch, and can be changed. Existing ₹0 batches in dev data are left as they are.
- **Value at cost is worked out batch by batch.** Each batch's quantity left × that batch's cost, added up. The average cost per unit = value at cost ÷ quantity. "Profit if all sold" = quantity × selling price − value at cost.
- **Batch numbers stay as they are** (decided 23 Dec 2026). The page still shows "B" plus the arrival date, so batches from the same day share it; each batch's saved barcode tells them apart.
- **Pages that fail to load say so**, with a "Try again" button, like Purchases and Expenses.
- **Stock pages ask the server for only what they show**, with paging, search on the server and the place kept in the web address, like Purchases.

## Chunks

| # | Chunk | What you can check afterwards | Needs | Status |
| --- | --- | --- | --- | --- |
| 1 | Fix the count wording: "I counted this batch", and the quantity label "COUNTED IN THIS BATCH" | Browser: the words match what happens | - | Built, not committed |
| 2 | New batch cost required, at least ₹1: server checks on Add stock (new batch), new product and new variant; forms make the box required and pre-fill the latest batch cost | Test: blank, 0 and 0.5 are refused, 1 saves; browser shows the pre-filled cost | - | Built, not committed |
| 3 | Server: stock summary for one variant (quantity, value at cost batch by batch, average cost, latest cost, last stock in, last sold). Overview uses it | Check: value at cost equals the batches added up (chess board ₹1,191, not ₹405) | - | Built, not committed |
| 4 | Admin: "Couldn't load… Try again" on the stock list and the product stock page | Browser: with the API stopped, the error and Try again show; Try again loads once it's back | - | Built, not committed |
| 5 | Server: paged stock list (search by product, variant or SKU, stock and status worked out on the server, page clamp) | Check: pages match the full list in order; search matches; big-list check | - | Built, not committed |
| 6 | Admin: stock list on server paging, search and page kept in the address | Browser: paging, search, Back keeps the place | 5 | Built, not committed |
| 7 | Server and admin: the product stock page loads only its own product and that variant's stock, not every product and the whole shop's stock | Browser: opening an item sends only its own requests | 3 || Built, not committed |
| 8 | Stock movements tab: paged on the server, with its totals (purchased, opening, sold, used/out, added) worked out on the server. This also removes odd decimals like 0.30000000000000004 | Check: totals match the movement log; browser paging | - || Built, not committed |
| 9 | Claude connector: the stock list, one item's stock summary and paged movements | Connector check | 3, 5, 8 || Built, not committed |

## Left for later or to decide

- **"Last purchased" on the Overview** only counts stock that came in through a purchase. Chunk 3 can show "Last stock in" (any stock added) instead. Decide the label then.
- **Settings → Categories product counts** come from built-in sample products, not real ones. Separate from Stock; fix on its own.

## Notes

- Chunk 2: one check, `assertBatchUnitCost` in `server/api/src/capabilities/stocks/openingStock.ts`, used by Add stock (new batch), new product and new variant, and inside `recordOpeningStock` itself. At least ₹1, at most 2 decimal places. The admin forms use `unitCostProblem`, and only ask for a cost once there is opening stock. Record movement pre-fills the cost of the newest stock that came in (skipping old ₹0 batches); when there is none, the box is empty and must be filled.
- Chunk 3: `GET /variants/:id/stock` (`getVariantStockSummary`): on hand, value at cost batch by batch, average cost, latest cost (newest batch at ₹1 or more), last purchased and last sold days (India time). The Overview shows "Average cost" (with the latest cost under it) instead of one batch's "Purchase price"; the margin uses the average cost. Record movement's pre-filled cost now comes from the same latest cost. "Last purchased" still counts purchases only.
- Chunk 4: `features/stocks/useStockData.ts` loads products and stock together for the stock list, the variants page and the product stock page, and reports a failure. Each page shows "Couldn't load…" with Try again, or "Couldn't refresh…" above what it already has. The product page also reports a failed load of the item's batches or figures. Checked in the browser by making the tab's requests fail, then Try again. Chunks 1-3 also seen in the browser on 23 Dec.
- Chunk 5: `GET /stock/list?storeId=..&q=..&page=..&pageSize=..` (`listStockPage`, max 50 a page), by product name like the full list. Each product carries `onHand`, `stockStatus` and `variantStock`, worked out only for that page's variants. The admin list doesn't use it until chunk 6.
- Chunk 6: the Stocks page uses `GET /stock/list` (q, page, size in the address; Suspense in page.tsx; 300ms search wait; follows the server's page). It no longer uses `useStockData`. As the page holds one page only, Add/Edit product checks a repeated name with the server on save and shows it under the name field (`AddStockSheet` onSubmit can return `field: "name"`).
- Chunk 7: `GET /stock/products/:id` (`getProductStock`) sends one product with its per-variant stock. The variants page and the product stock page use `useProductStock` (in `useStockData.ts`) and no longer fetch every product or `/stock/current`. Seen in the browser: Milk's pages ask only for that product.
- Chunk 8: `GET /variants/:id/movements/page?kind=..&page=..&pageSize=..` (`listStockMovementsPage`, max 100, default 25) gives one page newest first, each row with its kind and exact signed quantity and cost value, plus totals over the whole history added up exactly in the database. "Opening" is still the item's first movement; later hand-made batches are "added". `StockMovementsTab` loads its own pages (filter chips go back to page 1). 1,396 checks match the old full list on every variant. Today's data had no float-decimal totals, so that fix isn't visible yet. Seen in the browser on chess board: totals, filters and the 18-row list.
- Chunk 9: Claude gets listStockPage, getProductStock, getVariantStockSummary, listStockMovementsPage and listInventoryBatches. The old all-at-once reads, `listCurrentStock` (`GET /stock/current`) and `listStockMovements` (`GET /variants/:id/movements`), were removed with their admin helpers, as nothing uses them now. Connector check: 18 pass; a product's movement totals add up to its stock on hand.
