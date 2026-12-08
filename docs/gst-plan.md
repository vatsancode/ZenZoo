# GST on bills: plan

8 Dec 2026. Questions answered (section 5), nothing built. This covers MVP checklist item 2. Part 1 (the store switch) is in detail; the rest is outlined so the switch doesn't block it.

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
| Owner switches GST on | Fills GSTIN, name and address, then saves. Bills made from then on carry GST. Old bills never change. |
| Items are still at 0% | The switch turns on anyway. They are billed with no tax until a rate is set. |
| Wrong GSTIN typed | Save is refused, with the reason under the field. |
| Owner switches GST off | New bills have no GST. The details are kept for next time. |
| A bill is open when it changes | It follows the new setting at once, like a price change. |
| The till was offline when it changed | It sells with the setting it had. The sale is saved as charged and flagged in Needs attention. |
| A bill is reprinted later | It prints the GSTIN and tax it was sold with. |
| A till still runs the old app | Its sales are saved without GST and flagged. |

### How it reaches the till

The till pulls a small "store details" record (GST on or off, GSTIN, name, address), keeps it for offline use and refreshes it every minute, as it does payment methods. The receipt header (checklist item 3) can use the same record.

### What each sale remembers

The GSTIN, business name and address it was made under (empty means no GST), and for each item its rate and tax. The server checks the till's sums against these, never against today's settings.

---

## 2. The rest of GST (outline)

| Piece | Idea |
|---|---|
| Rate | Set on **each variant**: any percent, and whether the price includes it or not. New variants start at **0%, added on top**. See section 3. |
| HSN code | One per item, shared by its variants. |
| Bill sums | In `@zenzoo/pricing`, so till and server agree to the paisa. Tax is worked out on each line after discounts, then split half CGST, half SGST. One bill can mix both kinds of price. |
| IGST | Not included: counter sales are within the store's state. |
| Till sale | A new sale version. Sales queued in the old version still upload. |
| Database | Today's rules assume tax is **added on top** of the price. They need changing for prices that include it. |
| Admin POS | Uses the same sums. |
| Receipt | "Tax invoice", GSTIN, address, tax by rate. |
| Returns | The refund includes its share of the tax, and the reports take that tax back off. |
| Reports | Tax collected, by rate and by month. |

---

## 3. Rate on each variant (agreed)

| Price Rs 100, rate 5% | Customer pays | Tax shown |
|---|---|---|
| Added on top (the default) | Rs 105.00 | Rs 5.00 |
| Included in the price | Rs 100.00 | Rs 4.76 |

- Set while adding a product, changed any time later.
- The rate and the included / on top choice reach the till with the catalogue.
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

To confirm with your accountant before real trading: the current rate slabs, the HSN digits needed for your turnover, whether the till receipt numbers are fine as invoice numbers, and what to head a bill where every item is 0%.
