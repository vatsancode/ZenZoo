# GST: work chunks

8 Dec 2026. The plan in [gst-plan.md](gst-plan.md) is agreed. **One chunk at a time: discuss it, agree, build it, check it, then the next.**

**Admin billing only:** chunks 8 to 11 (the till) are parked. Numbers are kept so earlier references still work.

The GST switch, store badge and GST report are shown everywhere since chunk 14 (no longer hidden on the live site).

## Order

| # | Chunk | What you can check afterwards | Needs | Status |
|---|---|---|---|---|
| | **Setting up** | | | |
| 1 | Store GST details: saved and checked by the server | Tests: a wrong GSTIN is refused | - | Committed |
| 2 | Admin: the store's GST popup | Fill it in and see it saved | 1 | Committed |
| 3 | Variant rate, included / on top and HSN: database and server | Tests: new variants start at 0%, on top | - | Built, not committed |
| 4 | Admin: GST fields on product, variant and made-to-order forms; GST column in the variants table | Set 5% on a product | 3 | Built, not committed |
| | **The sums** | | | |
| 5 | Tax calculation | A table of example bills with their totals | - | Built, not committed |
| 6 | Sale records can hold tax | Old sales look the same as before | 5 | Built, not committed |
| | **Selling and seeing it** | | | |
| 7 | Admin POS: bills with tax | Sell on admin and see the tax saved | 4, 6 | Built, not committed |
| 12 | Admin: tax on a sale and on returns | Return one item, its tax comes back | 7 | Built, not committed |
| 13 | Admin: tax report | Tax by rate for a month | 12 | Built, not committed |
| 14 | Show the switch and test it all | Switch on a store and sell | all above | Built, not committed |

## Parked (till app)

| # | Chunk |
|---|---|
| 8 | Server: accept till sales with tax |
| 9 | Till: receives GST details and rates |
| 10 | Till: bill shows tax and saves it |
| 11 | Till: GST receipt |

## What to discuss in each

| # | To decide |
|---|---|
| 3 | Settled: rate 0 to 100 with two decimals; HSN optional; new variants start at 0%. |
| 4 | Where the fields sit; setting many at once. |
| 5 | Rounding; the CGST / SGST split; discounts on "included" prices; a rupee discount and what total it comes off. |
| 6 | Mostly technical. I'll explain what changes. |
| 7 | How tax appears on the admin bill. |
| 12 | Settled: GST comes back in the same share as the money refunded (confirm with accountant). Profit leaves out GST still owed. Sales totals include GST. |
| 13 | Settled: Sales → GST report, one month, one store; by rate, by HSN ("No HSN"), every bill and return; CSV download. A return counts in its own month. Till sales left out, with their total noted. |
| 14 | "GST applies to admin billing only" in the popup; test list; what to confirm with the accountant. |

## Settled

| # | Decision |
|---|---|
| Plan | Per-store on / off. Rate per variant, 0% added on top to start, included or on top. 0% is 0%. No composition scheme. No IGST. |
| 5 | GST per item after discounts; a rupee discount comes off before excluded GST is added; CGST and SGST each rounded to the paisa; the bill keeps paise. |
| Scope | Admin billing only. The till app has no GST until a client asks. |
| 3, 4 | The rate is typed (no quick picks); a switch chooses excluding (on) or including (off). HSN optional. New variants don't copy the other variants' rate. |
