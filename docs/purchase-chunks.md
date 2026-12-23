# Purchases: work chunks

22 Dec 2026. From a read-through and test of the Purchases list. **One chunk at a time: build it, check it, then the next.**

The problem: the list, a single purchase, the purchase form, the vendor page and a product's stock page all download every purchase with all its items.

## Agreed rules

- The list is paged on the server, newest **purchase date** first (ties: newest entered).
- Search (invoice, vendor, status) runs on the server.
- A single purchase is fetched on its own.
- Duplicate invoice numbers are refused by the database (`idx_purchases_supplier_reference_unique`); the form no longer downloads the list to check.
- Search, page and page size live in the web address; any change to the search goes to page 1; a page past the end gives the last page.
- Date and status filters and totals: left for later.

## Order

| # | Chunk | What you can check afterwards | Needs | Status |
|---|---|---|---|---|
| 1 | Server: get one purchase (`GET /purchases/:id`), with its vendor name | Test: one purchase comes back; another store's or a missing one is refused | - | Built, not committed |
| 2 | Admin: detail and edit pages fetch the one purchase | Browser: opening a purchase sends one purchase request, not the list | 1 | Built, not committed |
| 3 | Form: drop the list download for the invoice check; show the database's refusal on the invoice field | Browser: a repeated invoice is refused under the field | - | Built, not committed |
| 4 | Server: paged list (search, purchase-date order, vendor name on each row, page clamp); filters for one vendor and for one variant | Checks: pages match every purchase in order; search matches; big-list check | - | Built, not committed |
| 5 | Admin: Purchases list on server paging (address, page 1 on search, follows the server's page) | Browser: paging, search, Back keeps the place | 4 | Built, not committed |
| 6 | Admin: vendor page and product stock page ask only for their own purchases | Browser: each sends a narrowed request | 4 | Built, not committed |
| 7 | Claude connector: paged purchases and the one-purchase tool | Connector check | 1, 4 | Built, not committed |

## Notes

- Chunk 1: `GET /purchases/:id` (`getPurchase`, also offered to Claude). Every purchase response now carries `supplierName`.
- Chunk 3: migration `20261222010000_purchase_invoice_any_case` makes the database rule ignore capital letters ("INV1" = "inv1"), as the form's old check did. The server's message now says "This vendor already has a purchase with that invoice number."
- Chunk 4: `GET /purchases?page=..` is paged, with `q`, `supplierId`, `variantId` and `pageSize` (max 50); newest purchase date first. Until chunks 5 and 6, `GET /purchases` without `page` still sends every purchase (`listAllPurchasesForAdmin`) for the list, vendor and stock screens; remove it after chunk 6.
- Chunk 6: new `GET /purchases/summary` (`getPurchasesSummary`: count, spent, quantity, last date and vendor, for a vendor or a variant; ordered and received only). The vendor tiles and the stock page's purchase history use it; the history table pages with `variantId` and `boughtOnly`. The stock history now leaves out drafts and cancelled purchases, like the vendor page. The every-purchase route (`listAllPurchasesForAdmin`) is removed: `GET /purchases` is always paged.
- Chunk 7: no new code was needed; listPurchases, getPurchase and getPurchasesSummary all have descriptions, so the connector offers them. A connector check (13 checks) calls each one as Claude would.
