# Admin POS: printing the bill

11 Dec 2026, revised 13 Dec 2026. Plan agreed (see Settled). Chunks 1 to 7 built, not committed. Follows the GST work in [gst-chunks.md](gst-chunks.md). Admin billing only; the till app prints its own receipts. **Browser printing only:** no direct printer connection.

## Today

- Admin POS saves the sale and shows "Sale INV-0007 saved", but nothing prints.
- The sale already keeps its GSTIN, business name, and each line's rate, included / on top, tax and HSN.
- The sale keeps one address, phone and email as they were when it was made: the GST address on a GST sale, the store's address otherwise ([store-address-plan.md](store-address-plan.md) chunk 5).
- The sale screen doesn't send the address, phone, email or HSN yet. The bill needs them.

## How printing works from admin

Admin is a web page, so it prints through the **browser's print box**. The cashier picks the printer once; the browser remembers it.

- Any printer installed on the computer works: USB or network, roll or A4.
- Printing without the print box needs a Chrome setting on that computer. Optional, explained in a help note.
- The app never talks to the printer itself, so it can't tell whether a bill came out.

## What the bill looks like

Store with GST on, on a roll (A4 has the same parts, laid out as a full-page invoice):

```
          TAX INVOICE
      Sri Traders Pvt Ltd
   12 Main Road, Chennai 600001
     GSTIN 33ABCDE1234F1Z5

Bill INV-0007      11 Dec 2026 4:42 PM
Customer: Walk-in

Item              Qty   Rate    Amount
Dog food 1kg        2  250.00   500.00
  HSN 2309  GST 5%
Leash               1  300.00   300.00
  HSN 4201  GST 18% incl.
--------------------------------------
Subtotal                        800.00
Discount                        -40.00
CGST                             11.90
SGST                             11.90
TOTAL                           823.80

GST    Taxable    CGST    SGST
5%      475.00   11.88   11.88
18%     241.53   21.74   21.74
(18% is inside the price)

Cash                            900.00
Change                           76.20

     Thank you! Visit again.
```

Store with GST off: the store name on top, no "Tax invoice", GSTIN, rates or tax table. The figures above are only to show the layout.

## Stories

| Story | What happens |
|---|---|
| Sale saved | "Print bill" on the "Sale saved" line. |
| Printing later | "Print bill" on the sale's page in Sales, for any admin sale, old ones included. |
| Printed a second time | Looks the same as the first. No "DUPLICATE" mark. |
| Store switched GST on or off later | The bill prints as the sale was made. |
| Store address changed later | The bill prints the address saved on the sale. |
| Sale made before 13 Dec 2026 | GST sales print their GST address with no phone or email; other sales print with no address. |
| Sale cancelled (voided) | Prints with "CANCELLED" on top. |
| Sale had a return | The bill prints as sold. The return is not on it. |
| Till sale opened in admin | No print button: the till prints its own. |
| Printer off or no paper | The browser says so; print again from the sale. |

## Chunks

| # | Chunk | Check afterwards |
|---|---|---|
| 1 | The sale screen also sends the saved address, phone, email, each line's HSN, GST rate and included / on top, the payments and change | Old sales still open fine |
| 2 | Paper choice per store: 80 mm roll, 58 mm roll or A4 (A4 to start), in Edit store | Set it for a store and see it saved |
| 3 | The bill's content worked out once, in shared code with tests: header, lines, totals, CGST / SGST and the tax table by rate | Example bills, GST and non-GST, match the sample above |
| 4 | Roll bill layout (80 mm and 58 mm): a print-only page built from the saved sale | GST and non-GST bills at both widths, in print preview |
| 5 | A4 invoice layout | The same sales on A4 |
| 6 | "Print bill" after a sale and on every sale's page; CANCELLED mark | Print a new sale, reprint it, reprint an old one, print a cancelled one |
| 7 | Help note on setting up the printer in the browser | Follow it on a fresh computer |

## Later

- A footer for every store (receipt header, MVP item 3).
- Printing a return (a credit note under GST).
- The customer's GSTIN, for business customers.
- Logo.

## Settled

| Topic | Decision |
|---|---|
| Paper | Chosen per store: 80 mm roll, 58 mm roll or A4. A4 to start. |
| How | The browser's print box only. No direct printer connection. |
| When | A "Print bill" button. Nothing prints by itself. |
| Reprint | Same button, any admin sale. No "DUPLICATE" mark and no print count. |
| Tax table | Printed under the total on GST bills, one row per rate. |
| Cancelled sale | Can be printed, marked CANCELLED. |
