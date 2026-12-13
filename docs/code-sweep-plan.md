# ZenZoo code sweep test plan (before the 5 manual test days)

Claude Code **tests** each module as if it ships to production straight after, using scripts and the browser. It does not read-and-guess: a bug is reported only when it was reproduced. Anything it cannot prove is flagged for a human.

## 1. Ground rules

- **Report only.** No bug fixes, no feature changes, no edits to product code. Fixes happen after you read the report.
- **Test code lives outside the product:** a new top-level `qa/` folder (scripts, test data, results). Nothing under `apps/`, `server/`, `packages/` or `prisma/` is touched.
- **Separate test database** (`zenzoo_test` on the same Docker Postgres) and a second API instance pointed at it, so your dev data is never changed. Reset to a known seed before each module.
- **Understand the business first, test second.** Tests follow what a shop owner and cashier actually do, not what a screen happens to allow.
- **MVP depth:** the normal path plus edge cases a real shop meets in a month (see section 5). No blue-moon cases. Those, plus performance and security, come in a later round.
- **Every result is one of:**
  - **Pass**: proven by a script or browser run.
  - **Bug**: reproduced, with steps and evidence, in a bucket (below).
  - **Needs human test**: can't be proven by me (reason given).
  - **Not an issue**: looked wrong, is correct; why.

### Bug buckets
| Bucket | Meaning |
|---|---|
| **Must fix** | Money, stock or tax wrong; sale lost or doubled; cannot complete the main job. Blocks production. |
| **Critical** | Real bug on a normal path with a workaround, or wrong data shown. |
| **Fix later** | Rare, cosmetic, wording. |

### In scope / out of scope
- **In:** setup and catalogue, vendors and purchases, stock, admin sales and returns, till sales and upload, customers and dues, payments and accounts, expenses, transactions, GST and report, dashboard, roles (does each role see what it should).
- **Out (mock design only):** employees and salary, slots and bookings.
- **Not verified in this round:** performance, security hardening, hosted server.
- **Needs a human (by nature):** real printer output, camera/barcode scanner, tablet install and app updates, "does it look right" on real screens, Bluetooth/USB. Claude Code can only test these against pretend devices.

## 2. Step 1: learn the business flow (no testing yet)

Claude Code reads `requirements.md`, `db-design.md`, `gst-plan.md`, the POS step logic files and the code, then writes `qa/business-flows.md`: for each flow, what the owner does, what must change in each module, and the numbers that must tie. You correct it in about 15 minutes. Wrong understanding here means wrong tests, so this is the gate.

Flows to confirm:

| Flow | What should happen across modules |
|---|---|
| **F1 Set up shop** | Store, GST, users and roles, payment methods → accounts exist; catalogue with variants, price, cost, GST rate. |
| **F2 Buy stock** | Purchase → receive (full or part) → stock and batches up; cost recorded; vendor balance up; payment → vendor balance down, account/ledger down. |
| **F3 Sell in admin** | Sale → stock down (right batch cost) → payment into the right account → customer due if on credit → GST per line and CGST/SGST split → profit → shows in sales list, ledger, dashboard, GST report. |
| **F4 Return** | Return → stock up → refund on the discounted price → payment out of the account → GST report and profit reduce → customer due reduces if it was credit. |
| **F5 Sell on the till** | Till sale saved offline → uploads → same effects as F3; price/stock problems become flags or held sales → resolved on Needs attention → effects then land. |
| **F6 Customer dues** | Credit sale → due; payment → due down, account up; statement matches. |
| **F7 Expenses** | Expense → account down, ledger, dashboard profit/cash. |
| **F8 Stock movements** | Manual adjustment, damage, transfer between stores → stock per store, movements history, no negative surprise. |
| **F9 Edit after the fact** | Change a price, GST rate, cost, product name or customer name → old sales, reports and statements must keep their old values; new ones use the new. |
| **F10 Roles** | Owner, manager, cashier each see and can do only what the rules say. |

## 3. Step 2: build the test kit (in `qa/`)

- **Seed script:** two stores (GST on / off), three roles, vendors, ~30 products with variants and rates 0/5/12/18%, customers, payment methods.
- **API test scripts** (the server is the source of truth): run each flow end to end by calling the API, then read the database.
- **Tie-out checks** (the heart of the sweep): after every flow, assert the numbers agree across modules, for example
  - stock on hand = received − sold + returned ± movements
  - vendor balance = purchases − payments
  - customer due = credit sales − payments − credit returns
  - account balance = sum of its ledger entries
  - sale total = sum of lines + tax − discount; GST report = sum of sale and return tax
  - dashboard totals = sales list totals for the same period
- **Browser runs** (Chrome extension) for the admin screens: do the screens show what the API/database says, do forms save, do errors show, does the data from module A appear in module B after an add or edit. Screenshots saved as evidence.
- Existing unit tests (`pnpm typecheck`, lint, `packages/pricing`, `server/api`) are run first as a baseline; failures are findings.

## 4. Step 3: test module by module

Order: money first. For each module run **happy path → cross-module effects → MVP edge cases**, then record results in `qa/results/<module>.md`.

| # | Module | Cross-module checks (what must reflect where) |
|---|---|---|
| 1 | **Pricing and GST** | Same bill calculated by the shared package, the server and the admin screen gives identical totals; rate change doesn't alter old sales. |
| 2 | **Setup, catalogue, stores, users** | New product/variant appears in POS grid, purchase picker, stock, till catalogue; GST toggle changes billing; store address appears on sale; role change takes effect. |
| 3 | **Vendors and purchases** | Receive → stock and batches; payment → vendor balance, account, transactions; edit purchase after receive. |
| 4 | **Stock** | Movements and transfers → stock per store, history, product list; sales and returns move stock correctly. |
| 5 | **Admin sales and returns** | Everything in F3/F4: stock, account, customer due, GST report, profit, dashboard, transactions. |
| 6 | **Customers and dues** | Credit sale, payment, statement, quick-add customer from POS shows in Customers. |
| 7 | **Till upload and Needs attention** | F5 with the simulated device: sales uploaded once, flags and held sales, resolve, effects land; retry and duplicate upload give one sale. |
| 8 | **Payments, accounts, expenses, transactions** | Every money event from the modules above appears once, with the right sign and account. |
| 9 | **Dashboard and GST report** | Totals equal the sources for today, this month, and with a return and an edit in between. |
| 10 | **Roles** | Each role's menu, pages and API calls (functional check only; deeper security later). |

## 5. MVP edge cases to include (and not to)

**Include** (things a shop does regularly): a bill with mixed GST rates plus a discount; split payment and change; sell the last unit and more than in stock; part and full return; credit sale then part payment; receive a purchase in two parts; pay a vendor in parts; change a price or GST rate then look at old sales; two quantities of the same product on one bill; zero-rated and GST-off store; double-click Save; refresh mid-save; till sale made offline then uploaded; same till sale uploaded twice; price changed in admin while the till was offline.

**Leave for the later round:** clock tampering, 50,000 products, ten tills at once, corrupted databases, replayed or modified batches, huge numbers and unusual text, deep security attacks, load.

## 6. Step 4: report

`qa/REPORT.md` (and a copy in `docs/code-sweep-findings.md`) with:
1. Summary: modules tested, passed, bugs by bucket, human-test list.
2. Per bug: ID, module, steps to reproduce, expected vs actual, evidence (script output or screenshot), related code location, bucket, which other modules it affects.
3. **Needs human test** list, each with the exact steps and what to look for.
4. **Not an issue** list with reasons.
5. Coverage gaps: what was not tested and why.

You read it, decide what gets fixed (a separate step, not part of the sweep), then the 5 manual test days use the human-test list and the fixed items.

## 7. Done when
All 10 modules have a result file; every flow F1–F10 has been run with its tie-outs; every bug is reproduced with evidence; no product file was changed (`git status` shows only `qa/` and docs); and you have read the report.
