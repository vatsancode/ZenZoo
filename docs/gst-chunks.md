# GST: work chunks

8 Dec 2026. The plan in [gst-plan.md](gst-plan.md) is agreed. **One chunk at a time: discuss it, agree, build it, check it, then the next.** Nothing is built yet.

**Before chunk 1:** commit the unfinished Needs attention work. It has changes in files that chunks 1, 4 and 6 are likely to need.

The GST switch stays hidden until chunk 14.

## Order

| # | Chunk | What you can check afterwards | Needs | Status |
|---|---|---|---|---|
| | **Setting up** | | | |
| 1 | Store GST details: saved and checked by the server | Tests: a wrong GSTIN is refused | - | Next to discuss |
| 2 | Admin: the store's GST popup | Fill it in and see it saved | 1 | |
| 3 | Variant rate and HSN: saved by the server | Tests: new variants start at 0%, on top | - | |
| 4 | Admin: rate and HSN when adding or editing | Set a rate on a product | 3 | |
| | **The sums** | | | |
| 5 | Tax calculation, shared by till and server | A table of example bills with their totals | - | |
| 6 | Sale records can hold tax | Old sales look the same as before | 5 | |
| | **Selling** | | | |
| 7 | Admin POS: bills with tax | Sell on admin and see the tax saved | 4, 6 | |
| 8 | Server: accept till sales with tax | Tests: old and new till sales both save | 6 | |
| 9 | Till: receives GST details and rates | Change a rate in admin, the till picks it up | 2, 4 | |
| 10 | Till: bill shows tax and saves it | Make a sale offline, it uploads with tax | 8, 9 | |
| 11 | Till: GST receipt | Print and reprint a tax invoice | 10 | |
| | **Seeing it** | | | |
| 12 | Admin: tax on a sale and on returns | Open a sale, return one item | 7, 10 | |
| 13 | Admin: tax report | Tax by rate for a month | 12 | |
| 14 | Show the switch and test it all | Switch on a store and sell both ways | all | |

The server learns to accept taxed sales (8) before any till sends one (10).

## What to discuss in each

| # | To decide |
|---|---|
| 1 | The exact fields; address as one box or separate lines; who can change them. |
| 2 | Popup layout and wording; what shows in the Stores list when GST is on. |
| 3 | Limits on the rate; whether HSN is optional; what copied and purchase-added items get. |
| 4 | Where the fields sit; quick picks for common rates; setting many at once. |
| 5 | Rounding; the CGST / SGST split; discounts on "included" prices; a rupee discount and what total it comes off. |
| 6 | Mostly technical. I'll explain what changes. |
| 7 | How tax appears on the admin bill. |
| 8 | Which differences get flagged in Needs attention, and their wording. |
| 9 | Mostly technical. What the till does before it has the details. |
| 10 | Tax lines on the bill; what an open bill does when a rate changes. |
| 11 | Receipt layout on 58 mm and 80 mm paper. |
| 12 | What a return shows. |
| 13 | Which columns; export for the accountant. |
| 14 | Test list; what to confirm with the accountant first. |

## Settled

| # | Decision |
|---|---|
| Plan | Per-store on / off. Rate per variant, 0% added on top to start, included or on top. 0% is 0%. No composition scheme. No IGST. |
