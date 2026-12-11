# GST on bills: plan

8 Dec 2026. Questions answered (section 5). The store's GST details and popup are committed. This covers MVP checklist item 2. **GST works in admin billing only; the till app is parked** (section 2).

---

## 1. The store switch

**Where:** Settings → Stores → a store's menu → **GST**. Each store has its own. It needs the same permission as renaming a store.

| Field | When GST is on | Notes |
|---|---|---|
| GST on bills | the switch | Off for every store to start. |
| GSTIN | required | 15 characters. Typos are caught by its check digit. Two stores may share one. |
| Business name | required | The registered name. Starts as the store name. |
| Address | required | A GST bill must carry it. Stores have no address today. |

The state comes from the first two digits of the GSTIN, so it isn't asked.

### Stories

| Story | What happens |
|---|---|
| Owner switches GST on | Fills GSTIN, name and address, then saves. Admin bills made from then on carry GST. Old bills never change. |
| Items are still at 0% | The switch turns on anyway. They are billed with no tax until a rate is set. |
| Wrong GSTIN typed | Save is refused, with the reason under the field. |
| Owner switches GST off | New bills have no GST. The details are kept for next time. |
| A bill is open when it changes | It follows the new setting at once, like a price change. |
| An old sale is opened later | It shows the GSTIN and tax it was sold with. |
| A sale is made on the till | No GST, whatever the switch says. |

### What each sale remembers

The GSTIN, business name and address it was made under (empty means no GST), and for each item its rate and tax.

---

## 2. The rest of GST (outline)

**Admin billing only.** Few clients use GST, and only on a few products, so the till app doesn't change for now.

| Piece | Idea |
|---|---|
| Rate | Set on **each variant**: any percent, and whether the price includes it or not. New variants start at **0%, added on top**. See section 3. |
| HSN code | Optional. One per item, shared by its variants. |
| Bill sums | In `@zenzoo/pricing`. Tax is worked out on each line after discounts, then split half CGST, half SGST. One bill can mix both kinds of price. |
| IGST | Not included: counter sales are within the store's state. |
| Database | Today's rules assume tax is **added on top** of the price. They need changing for prices that include it. |
| Admin POS | Bills with tax. |
| Returns | The refund includes its share of the tax, and the reports take that tax back off. |
| Reports | Tax collected, by rate and by month. |

### Parked until a client asks

GST on the till bill, the till receipt, till sync of store details and rates, and tax on uploaded till sales.

**What this means for a store with GST on that also sells on the till:**

| Rs 100 item at 5% | Admin POS | Till app |
|---|---|---|
| Added on top | Charges Rs 105 | Charges Rs 100, so Rs 5 is missed |
| Included | Charges Rs 100, shows Rs 4.76 tax | Charges Rs 100, no tax recorded |

Till sales are also missing from the tax report. The GST popup says "GST applies to admin billing only".

---

## 3. Rate on each variant (agreed)

| Price Rs 100, rate 5% | Customer pays | Tax shown |
|---|---|---|
| Added on top (the default) | Rs 105.00 | Rs 5.00 |
| Included in the price | Rs 100.00 | Rs 4.76 |

- Set while adding a product, changed any time later.
- The rate is typed in; a switch above it chooses excluding (on) or including (off).
- A new variant starts at 0%; it doesn't copy the product's other variants.
- The till doesn't receive rates for now.
- A changed rate counts like a changed price: open bills take the new one.
- While the store's GST is off, rates are kept but not used.

---

## 4. Build order

One small chunk at a time, in [gst-chunks.md](gst-chunks.md). The switch stays hidden until the last one, so no store can turn GST on while bills can't show it.

---

## 5. Questions

| # | Question | Answer |
|---|---|---|
| 1 | Do prices include GST? | **Agreed:** chosen per variant; 0% added on top to start. |
| 2 | Variants still at 0% when switching on? | **Agreed:** 0% is 0%. No check or warning; revisit if customers ask. |
| 3 | Composition scheme shops (small shops that charge no GST on the bill)? | **Agreed:** left out. GST is a plain on / off. |

To confirm with your accountant before real trading: the current rate slabs, the HSN digits needed for your turnover, whether the sale numbers are fine as invoice numbers, and what to head a bill where every item is 0%.
