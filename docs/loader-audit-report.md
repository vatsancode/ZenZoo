# Missing-loader audit (admin web + POS app)

Date: 2026-12-15. Method: read the code only (no app was run, nothing was changed). Findings are what the code does; the "few seconds" feel is inferred from how Next.js behaves, not timed.

## The short answer

Saving things is mostly fine. The shared `Button` has a `loading` spinner and `useSingleFlight` blocks double clicks, and forms, sheets and modals use them (about 50 files). The confusing part is **going to another page**. Nothing on screen reacts between the click and the new page, because:

1. There is **no `loading.tsx` anywhere** in `apps/admin/app` (checked all 39 pages).
2. There is **no top progress bar** (no NProgress or similar) and no "pending" state on any link or row.
3. Every page is a server page that wraps a client screen, so Next must fetch the page first. The old page stays frozen until it is ready. In `next dev` this is the worst, since the page compiles on the first visit.
4. After the page appears, many screens then fetch their own data and show only plain text such as "Loading sales..." (no skeleton, no spinner).

So there are two gaps: **(A) the click-to-page gap** and **(B) the page-appears-but-data-not-yet gap**.

---

## A. Clicks that go to another page with no feedback

None of these show anything while waiting, and none block a second click.

| # | Where | Click | File |
|---|---|---|---|
| A1 | Sidebar | every menu link (Dashboard, Sales, Stocks, and so on) | `components/Sidebar.tsx:141` |
| A2 | Every detail page | round back button | `components/PageHeader.tsx:40` |
| A3 | Sales list | any row, plus the "Needs attention" and "GST report" links | `features/sales/SalesTable.tsx:385, 299, 314` |
| A4 | Purchases list | any row, and the **New purchase** button | `features/purchases/PurchasesTable.tsx:160, 138` |
| A5 | Vendors list | any row | `features/vendors/VendorsTable.tsx:211` |
| A6 | Customers list | any row, and "open existing customer" in the sheet | `features/customers/CustomersTable.tsx:239, 260` |
| A7 | Employees list | any row | `features/employees/EmployeesTable.tsx:299` |
| A8 | Stocks list | any row | `features/stocks/StocksTable.tsx:306` |
| A9 | Variants list | any row | `features/stocks/VariantsTable.tsx:239` |
| A10 | Purchase detail | **Edit** button (draft) | `features/purchases/PurchaseDetail.tsx:348` |
| A11 | Purchase detail | vendor name link | `features/purchases/PurchaseDetail.tsx:441` |
| A12 | Customer detail | a sale row, and a statement row | `features/customers/CustomerDetail.tsx:677`, `CustomerStatement.tsx:408` |
| A13 | Dashboard | every card title link and every recent-sale link | `components/DashboardScreen.tsx:55, 185-357` |
| A14 | Settings home | every tile | `features/settings/SettingsHome.tsx:180` |
| A15 | Transactions | links to the source sale or purchase | `features/transactions/TransactionsTable.tsx:118` |
| A16 | Attention page | sale links | `features/sales/SaleAttention.tsx:216` |
| A17 | Sales / Slots | "Add employees" link | `ServiceSetupFields.tsx:210`, `SlotsBoard.tsx:294` |

Worst offenders for repeat clicks: **table rows (A3 to A9)**. A row looks clickable, you click, nothing changes, so people click again. Because `router.push` runs each time, the second click queues another navigation.

### A-extra: after a save, the app moves you to another page

These do show a button spinner during the save, but then the page change itself has no loader, and the button can unlock before the next page opens.

| Where | What | Note |
|---|---|---|
| Add product sheet (Stocks) | after save goes to the product's variants or stock page, `StocksTable.tsx:157` | sheet closes first (`closeSheet()`), then the page waits with nothing shown |
| Add variant (Current stock) | goes to variants page, `CurrentStockView.tsx:227` | same |
| Purchase form | after save goes to the purchase, `PurchaseForm.tsx:359, 751` | sign-in and this form use `"leaving"` to stay locked, which is the good pattern |
| Sign in | `SignInForm.tsx:33-38` | **already handled well** (stays locked until the page opens) |

---

## B. Page opens, then data loads with no real loader

Plain text only ("Loading..."), no skeleton or spinner, so the page looks empty or broken for a moment.

| Page | What shows | File |
|---|---|---|
| Sales list | text "Loading sales..." | `features/sales/SalesTable.tsx:370` |
| Sale detail | text "Loading sale..." | `features/sales/SaleDetail.tsx:108` |
| Stocks list | text "Loading products..." | `features/stocks/StocksTable.tsx:287` |
| Variants | text "Loading variants..." | `features/stocks/VariantsTable.tsx:184` |
| Current stock | text "Loading stock..." | `features/stocks/CurrentStockView.tsx:238` |
| Catalogue | no first-load placeholder found (list is `null` until loaded) | `components/CatalogueTable.tsx:85` |
| Transactions | `data` is `null` until loaded, no placeholder found | `features/transactions/TransactionsTable.tsx:45` |
| Audit log | text "Loading the audit log..." | `features/settings/AuditLog.tsx:320` |
| Profile | text "Loading profile..." | `components/ProfileScreen.tsx:54` |
| Dashboard | text "Loading..." inside the recent-sales card only | `components/DashboardScreen.tsx:197` |
| Settings sub-pages: Users, Categories, Units, Payment methods, Accounts, Transfers, Expense categories | no skeleton found, only the form buttons have loaders | `features/settings/*Settings.tsx` |

**Pages that do this properly** (skeletons plus a retry on failure): Customers, Employees, Expenses, Purchases, Vendors, Platform tenants, GST report, Attention, Stores, POS devices, AI connectors, Slots board, and the four detail pages (customer, employee, purchase, vendor) via `DetailPageLoading`.

---

## C. Other clicks with a missing or weak loader

| Where | Problem | File |
|---|---|---|
| Sign out (sidebar) | click, wait for the server, then jump. No spinner, can be clicked again | `Sidebar.tsx:236` |
| Sign out (platform) | same | `features/platform/PlatformSignOutButton.tsx:16` |
| Store switcher | picking a store calls `window.location.reload()` with no message. Whole page goes blank-ish for seconds | `components/StoreSwitcher.tsx:44` |
| GST **Download** | button runs the download with no loading state, and is disabled only until the report exists | `features/sales/GstReportView.tsx:87` |
| Sale detail: **Cancel sale** (void) | label changes to "Cancelling..." and button disables, but **no spinner** (uses `disabled`, not `loading`) | `SaleDetail.tsx:666-672` |
| Tenant sheets (platform) | "Creating..." / "Saving..." text with `disabled`, no spinner, and not guarded by `useSingleFlight` | `CreateTenantSheet.tsx:127`, `TenantDetailSheet.tsx` |
| Allow Claude page | handled (has loading) | `ConnectConsent.tsx` (fine) |
| Session expiry | any 401 does a hard `window.location.href = "/sign-in"` with no message | `lib/auth.ts:50, 68` |

The "disabled instead of loading" ones are minor: the click can't repeat, it just lacks the spinner the rest of the app has.

---

## D. POS tablet app (`apps/pos`)

Much better. Pairing, PIN sign-in, payment, receipt printing, printer test and customer search all show `loading` or `ActivityIndicator`. Remaining small gaps:

- Sales history: tapping a sale row calls `router.push` (`features/sales/SalesScreen.tsx:81`) with no pending state, but the screens are local so the delay is short.
- Sales history, while loading, shows nothing at all (`SalesScreen.tsx:216`: `loading ? null : ...`).

---

## What to do about it (suggested order, not done)

1. **One global fix** for all of section A at once: a thin progress bar at the top of the app that starts on any link or `router.push` and ends when the new page shows. That alone covers A1 to A17 and the A-extra rows. About one small component in the app layout.
2. **Add a `loading.tsx`** for `app/(app)` (the AccessGate-style skeleton already exists to copy), so the page area shows a skeleton the moment you click.
3. **Row and button pending state**: for table rows, ignore a second click while navigating; for **New purchase** and **Edit**, use `Button loading` with `useTransition`.
4. **Replace the plain "Loading..." text** (section B) with the existing `Skeleton` components, using the same shape as Customers or Vendors.
5. **Small ones (section C)**: spinner and double-click guard on sign out, a short "Switching store..." state before the reload, loading on Download, and `loading` instead of `disabled` on Cancel sale and the tenant sheets.

Counts: 17 groups of navigation clicks with no feedback (about 30 individual spots), 11 data screens with plain-text or no loading state, 8 smaller button gaps, 2 minor POS items.

## Limits of this audit

Code reading only. I did not run the app or time any click, so I can't say which screens are slowest. The "Catalogue", "Transactions" and the Settings sub-pages entries in section B mean "I found no placeholder in the code"; I did not open each to confirm they are blank on screen.
