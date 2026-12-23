# Expenses: work chunks

22 Dec 2026. Agreed from a read-through of the Expenses page. **One chunk at a time: build it, check it, then the next.**

Not in production yet, so existing dev expense data may be deleted; only new bills must be right.

## Agreed rules

- **One category per bill.** A bill can still have several lines (description and amount), but they all sit under the bill's one category.
- **Paid** = bills dated in the chosen period that are paid, counted by the bill date (as today).
- **To pay** = every unpaid bill, whatever dates are picked, with how many are overdue.
- **A paid date can't be in the future** - refused by the form and by the server.
- The page opens on **This year**.
- Filters and page live in the web address; any filter change goes back to page 1.

## Order

| # | Chunk | What you can check afterwards | Needs | Status |
|---|---|---|---|---|
| 1 | One category per bill: database and server (migration, add/edit, how a bill is sent, Dashboard, category checks) | Migration applies; a bill with two categories is refused; Dashboard spending by category unchanged | - | Built, not committed |
| 2 | One category per bill: admin (one category picker on the form, table, filter). Then remove the server's stop-gap: `categoryId` on each line (input.ts, dto.ts) | Add and edit a bill in the browser | 1 | Built, not committed |
| 3 | No future paid date (form and server, add / edit / mark paid) | Server refuses it in words; the date picker blocks it | - | Built, not committed |
| 4 | Paged list and totals on the server (search, status, dates, category, account; Paid, To pay, Bills, Biggest category) | Figures match today's page for the same filters, except To pay (all unpaid); check over a big list | 1 | Built, not committed |
| 5 | Expenses page on server paging (This year default, address, page 1 on any filter change) | Browser: paging, filters, Back keeps the place | 4 | Built, not committed |
| 6 | Lighter reload after saving (lists load once; save reloads the page and totals; clear message) | Browser: save, pay, delete | 5 | Built, not committed |
| 7 | Claude connector: paged expenses and a totals tool | Connector check | 4 | Built, not committed |

## Notes

- Chunk 1: migration `20261222000000_expense_one_category`. Existing bills took their biggest line's category (dev data only). The stop-gap that took a category on each line was removed in chunk 2.
- After a migration, restart the API server: it keeps the old database layout loaded.
- Chunk 4: `GET /expenses?page=..` (paged) and `GET /expenses/summary`, both with q, status, from, to, categories, accounts (category and account ids, comma lists) and timeZone. Claude gets the paged `listExpenses` and `getExpensesSummary`. The temporary all-bills route was removed in chunk 5: `GET /expenses` is always paged.
- Chunk 5: the address holds `q`, `status`, `from`/`to` (left out for This year; `dates=all` for every date), `category` (names, repeated), `accounts` (ids), `page` and `size`.
