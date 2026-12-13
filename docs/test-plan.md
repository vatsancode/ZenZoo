# ZenZoo 5-day test plan

5 days × 2 hours. Testers: you (owner of the code), Claude Code (helper at your desk), and one helper who sometimes joins on their own laptop over your Wi-Fi.

**Goal:** find the bugs that lose money, lose sales or show wrong numbers, then everything else. Day 5 ends with a go / no-go list.

**Order of work:** code sweep first ([code-sweep-plan.md](code-sweep-plan.md)), then the 5 test days, each going happy path → edge cases → detailed checks.

---

## 0. Before Day 1 (about 20 minutes, once)

### Let the helper's laptop reach your machine
The admin site and the server only accept the address they were set up with. If you use `localhost` and the helper uses your IP, one of you will get errors. **Both of you use your IP address.**

1. Find your IP: run `ipconfig` and note the IPv4 address (for example `192.168.1.20`).
2. `apps/admin/.env`: `NEXT_PUBLIC_API_URL=http://192.168.1.20:4000`
3. `server/api/.env`: `FRONTEND_ORIGIN=http://192.168.1.20:3000` and, if the till preview is used in a browser, `POS_ORIGINS=http://192.168.1.20:8081`
4. Allow ports 3000 and 4000 through Windows Firewall (Private network only).
5. Restart the server and admin. Both of you open `http://192.168.1.20:3000`.
6. Undo these after testing (keep a copy of the old `.env` lines).

Claude Code can make these changes and the firewall rules for you; ask it.

### Test data
- Ask Claude Code for a **seed script** that creates: 2 stores (one with GST on, one off), 3 users with different roles, 5 vendors, 30 products (some with variants, a few with 0%, 5%, 12%, 18% GST), 5 customers, 2 payment methods besides cash.
- Take a database backup before each day (`pg_dump` from the Docker Postgres on port 5433), so a broken day can be reset in a minute.

### Bug log
One sheet (or the existing `docs/testing/ZenZoo-Test-Cases.xlsx`) with columns:
`ID | Day | Screen | Steps | Expected | Actual | Severity | Screenshot | Status`

Severity:
- **S1 blocker**: money wrong, sale lost or doubled, stock wrong, cannot bill, data leaks to another store or user.
- **S2 major**: a feature fails but there is a way around it.
- **S3 minor**: wording, layout, slow screen.

Rule: **S1 is fixed the same day; S2 before Day 5; S3 goes on a list.**

---

## 1. Who does what

| Who | Best used for |
|---|---|
| **You** | Run the day's script, judge "does this feel right for a shop owner", log bugs. |
| **Claude Code** | Before each session: run all unit tests and typecheck, check the day's code for likely bugs, prepare data. After: reproduce and fix logged bugs, write a test for each S1 fix, check database totals against screen totals. |
| **Helper** (when free) | Fresh eyes: use a screen without instructions and note where they get stuck. A second user at the same time (two people editing one thing, two tills selling the last unit). Different role (log in as a cashier or manager and try to reach owner pages). |

If the helper can only come once, bring them on **Day 4** (two devices at once). If twice, Day 4 and Day 5.

---

## 2. The daily 2 hours

| Minutes | What |
|---|---|
| 0–10 | Restore or back up the database. Claude Code runs `pnpm typecheck` and the unit tests; any failure is the first bug. Quick smoke: sign in, open each main menu item once. |
| 10–80 | The day's **happy path** script, then its **edge cases** (below). |
| 80–105 | **Free attack**: try to break what you tested today (wrong inputs, back button, refresh mid-save, double-click Save). |
| 105–120 | Write up bugs, mark severity. Hand the list to Claude Code to fix before tomorrow. Re-test yesterday's fixes first thing next day. |

---

## 3. Day by day

### Day 1: Set-up and settings (the base everything else stands on)
Existing cases: `docs/testing/ZenZoo-Test-Cases-M2-Settings.xlsx`, `M4-Catalogue.xlsx`.

Happy path
- Sign in, sign out, wrong password.
- Create a store; edit its name, address, phone, email.
- GST: switch on, enter a GSTIN, save; switch off.
- Users and roles: add a manager and a cashier; each signs in and sees only what they should.
- Payment methods, accounts, units, categories, expense categories.
- Catalogue: add products, variants, prices, GST rate per variant, barcode/SKU.
- Till PIN, POS devices list.

Edge cases
- GSTIN: wrong length, lowercase, wrong check digit, wrong state code for the store's state, spaces.
- Phone and email: blank, letters in phone, `+91` prefix, very long.
- Names with Tamil/Hindi text, emoji, 200 characters, only spaces.
- Two products or variants with the same SKU or barcode.
- Price 0, negative price, price with 3 decimals, ₹10,00,000.
- Delete or turn off a category, unit or payment method that is already in use.
- A cashier opens an owner URL directly by typing it in the address bar.
- Two people edit the same store at once; who wins, is anything lost? (helper)

### Day 2: Buying and stock
Existing cases: `docs/testing/ZenZoo-Test-Cases-M3-Vendors.xlsx`.

Happy path
- Vendor: add, edit, view detail.
- Purchase: create, receive in full, pay in parts.
- Stock: current stock, batches, movements, record a manual movement (damage, adjustment), stock transfers between stores.

Edge cases
- Receive less than ordered, then the rest later; receive more than ordered.
- Payment larger than the bill; payment of 0; second payment fails halfway (refresh during save).
- Same product bought at two different costs: does the batch and profit use the right cost?
- Manual movement that would make stock negative.
- Transfer more than is in stock; transfer to the same store.
- Edit or delete a purchase after it was received and paid.
- Check: vendor balance on the vendor page = total of purchases − payments (ask Claude Code to check the database).

### Day 3: Selling in admin and the money that follows
Happy path
- Admin point of sale: add items, change quantity, discount, split payment, change due, quick-add customer, finish sale.
- Sales list, sale detail, filters.
- Return (part and full).
- Customer dues: sell on credit, record a payment, customer statement.
- Transactions / ledger, expenses.
- GST monthly report.

Edge cases (money)
- Bill with mixed GST rates (0%, 5%, 18%) plus a discount: check each line and the CGST/SGST split by hand or with Claude Code.
- Rounding: items at ₹0.99 × 3, discount that gives paise; is the total rounded the same way on screen, in the sale record and in the report?
- GST-off store: no tax shown anywhere.
- Switch GST on or off, or change a rate, then look at an **old** sale: it must keep its old tax.
- Return of a discounted item: is the refund the discounted price? Does the GST report reduce?
- Return more than was sold; return twice.
- Sell the last unit; sell more than is in stock.
- Pay with exactly the total, less than the total, much more (change).
- Double-click "Complete sale"; refresh during save. There must be one sale, not two or zero.
- Profit on the sale = price − cost of the batch used.

**Day 3 money check (most important test of the week):** do a small fixed "day of trade" (about 10 sales, 1 return, 1 credit sale, 1 expense, 1 purchase payment). Write the expected totals on paper first. Then compare with the dashboard, sales list, ledger, GST report and stock. Ask Claude Code to compare with the database too. Any difference is S1.

### Day 4: The till (POS app) and offline (best day for the helper)
Read before: `docs/offline-pos-edge-cases.md` (sections "Top 15" and "Suggested test scenarios").

Happy path
- Pair a tablet, owner PIN sign-in, catalogue arrives, bill, split payment, receipt, reprint, Sales screen.
- Barcode scan (scanner and camera).
- Sales reach admin; flags and held sales show on the admin "Needs attention" page and can be resolved.

Edge cases (pick in this order)
1. Turn Wi-Fi off, make 10 sales, kill the app twice in the middle, turn Wi-Fi on. Admin must show exactly 10 sales, no duplicates.
2. Turn Wi-Fi off just after pressing pay (server got it, phone didn't hear back). Still exactly one sale.
3. Two devices (your tablet + helper's laptop on admin POS, or two tills) sell the last unit at the same time.
4. While the till is offline, change a price and a GST rate in admin; sell on the till; reconnect. Is the sale flagged and the price handled as the docs say?
5. Remove the device in admin while it has unsent sales. Sales must not be lost.
6. Wrong PIN many times; lockout.
7. Change the tablet clock a day back / forward; sell; upload.
8. Printer off or out of paper during a sale: the sale still saves.
9. Uninstall/reinstall or re-pair: receipt numbers don't repeat.

### Day 5: Remaining modules, permissions, re-test and decision
(Employees and slots/bookings are mock designs only and are not tested.)
Happy path (first hour)
- AI connectors (Connect Claude), consent page, audit log.
- Dashboard numbers.

Edge cases
- Each role tries every page and every button (helper as cashier). Store B user tries to see store A data by changing the store ID in the URL.
- Server stopped while admin is open: error messages, no half-saved data.
- Browser back button and refresh on every form that saves money.

Second hour
- Re-run the Day 3 money check (after all fixes).
- Re-test every fixed S1 and S2 bug.
- **Go / no-go:** go only if zero open S1. List open S2 with a way around each. S3 goes to the backlog.

---

## 4. Asking Claude Code for help: ready prompts

- "Run typecheck, lint and all unit tests and tell me what fails."
- "Before I test Day N, read the code for <module> and list the 10 likeliest bugs, with steps to check each on screen."
- "Write a seed script with <data> into the dev database."
- "After my session: here is my bug list. Reproduce, fix, and add a test for each S1."
- "Check the database: do the sales, ledger, stock and GST totals for today match these numbers: …"
- "Set up my .env and firewall so a laptop on my Wi-Fi can use admin."

---

## 5. Not covered this week (say so honestly)
- Real printers on 58 mm and 80 mm paper, unless you have one at hand.
- Load (many tills reconnecting at once), 50,000 products.
- Hosted server, HTTPS, backups.
- Till features marked "Later" in `docs/pos-mvp-checklist.md` (day close, offline sign-in, open bills after restart) unless they are built by then.
