# Found money for Indian MSME makers and traders

Status: research notes as of November 2026. All legal and tax points need CA confirmation before they reach a customer.

Search budget: 16 of 16 web searches used. One returned a rate-limit error and is counted. No gap below was filled from memory.

## How to read the evidence and the rupee estimates

### Takeaway
No independent study was found that measures rupee leakage at Indian MSMEs in any category. Hard evidence covers the rules, a few court and audit cases, and tariff schedules. The loss percentages come from vendors or from assumptions made in these notes, and each is labelled below.

### Cited Findings
Labels used throughout:
- **[Official]**: government, regulator, or court document that was read.
- **[Practitioner]**: CA firm, tax portal, or accounting-software explainer.
- **[Vendor]**: a seller of the remedy, so its figures are marketing claims.
- **[Snippet]**: seen only in a search result; the page body was not read.
- **[Stale]**: dated before 2024, so possibly out of date. Older circulars that 2025–26 commentary still cites as current (for example Circular 173/05/2022-GST) are not tagged, but still need checking.

### Inferences
Reference firms used for every worked example. These are assumptions, not data.

| Firm | Profile | Derived figures |
|---|---|---|
| Firm T (trader) | Turnover ₹3 Cr; taxable purchases ₹2.4 Cr; average GST on purchases 15% | ITC pool = 2.4 Cr x 15% = ₹36 lakh a year. Payments to suppliers = 2.4 Cr + 36 lakh = ₹2.76 Cr |
| Firm M (maker) | Turnover ₹5 Cr, output at 5%; input goods ₹3 Cr at 18%; input-service ITC ₹6 lakh; high-tension power connection | Input-goods ITC = ₹54 lakh. Output tax = ₹25 lakh |
| Firm E (online seller) | Marketplace GMV ₹50 lakh a month; 1,500 shipments a month | GMV = ₹6 Cr a year |

Estimate labels:
- **[Estimate]**: arithmetic built on a cited rate.
- **[Placeholder]**: no rate could be found, so the percentage is invented for illustration. A pilot on real customer data must replace it before it appears in a pitch.

"At risk" and "found" are different things. Credit already claimed but exposed to reversal is risk avoided. Only credit that is eligible and unclaimed is cash the owner did not have before. The pitch should not add the two together.

### Gaps
- No India-specific benchmark for MSME leakage in any category. The most useful next step is measuring these rates on real ZenZoo customer data.

## GST input tax credit leakage: how much is lost, and what do tools miss?

### Takeaway
The rules create clear, detectable loss events, but the only loss rate found is a vendor's illustrative 4.2% of ITC at risk, and that example has an arithmetic flaw. Reconciliation tools are plentiful. The opening for ZenZoo is that it already holds the purchase and payment data, so Rule 37 and much of the matching need no CA workflow.

### Cited Findings
**Loss size**
- Vendor worked example: ITC at risk of ₹2.8 Cr on books ITC of ₹67.2 Cr (about 4.2%), split ₹1.6 Cr supplier non-filing, ₹0.7 Cr mismatches, ₹0.5 Cr Rule 37; year-one recovery ₹1.95 Cr (about 70%) — [Terra Insight, June 2026](https://www.terra-insight.com/insights/itc-recovery-rule-36-4-rule-37-india/) [Vendor]. The same article calls this a ₹68 Cr procurement firm, which cannot yield ₹67.2 Cr of ITC. Its monthly ITC pool of ₹5.6 Cr x 12 does give ₹67.2 Cr, so the ₹68 Cr label looks wrong.
- Same example shows a monthly gap of ₹60 lakh between books (₹4.2 Cr) and GSTR-2B (₹3.6 Cr), about 14%, before chasing suppliers — [Terra Insight](https://www.terra-insight.com/insights/itc-recovery-rule-36-4-rule-37-india/) [Vendor].
- Chronic defaulters (5–10% of suppliers) are said to drive 40–55% of the at-risk pool — [Terra Insight](https://www.terra-insight.com/insights/itc-recovery-rule-36-4-rule-37-india/) [Vendor].
- CAG findings measure over-claims from the government's side, not credit lost by small buyers: Gujarat flagged ₹1,555.51 crore of GSTR-2A vs 3B ITC differences within ₹2,606.6 crore of deviations — [A2Z Taxcorp summary](https://a2ztaxcorp.net/cag-report-gujarat-gst-deviations-worth-2606-cr-flagged/) [Snippet]. Karnataka: ₹1,143.58 crore linked to ITC lapses — [A2Z Taxcorp summary](https://a2ztaxcorp.net/?p=14608) [Snippet].

**Rules that create the loss**
- Rule 37: if the supplier is not paid within 180 days of invoice, ITC is reversed in proportion to the unpaid amount, with 18% interest from availment to reversal, paid in cash. Credit can be re-claimed on payment, but interest paid is not refunded — [TaxRoutine, April 2026](https://taxroutine.com/itc-reversal-rule-37/) [Practitioner].
- A dispute over defective goods does not stop the Rule 37 reversal; the article suggests a credit note to reduce invoice value — [TaxRoutine](https://taxroutine.com/itc-reversal-rule-37/) [Practitioner].
- Rule 37A: where a supplier filed GSTR-1 but not GSTR-3B, the buyer reverses credit even if it paid the supplier, and may re-claim once the supplier files. The article gives two different deadlines (30 September of the next FY, and the October GSTR-3B due 20 November), so the date needs verifying — [TaxRoutine](https://taxroutine.com/itc-reversal-rule-37/) [Practitioner].
- ITC can be claimed only to the extent shown in GSTR-2B; if the invoice never appears, the credit is lost — [Terra Insight](https://www.terra-insight.com/insights/itc-recovery-rule-36-4-rule-37-india/) [Vendor].
- Under the Invoice Management System, a Pending invoice does not reach that month's GSTR-2B — [Terra Insight, May 2026](https://www.terra-insight.com/insights/section-16-itc-ims-regime-india) [Vendor]. The page gives both a 30-day default and "day 31" for deemed acceptance and does not reconcile them.
- Practitioner guides list supplier non-payment, late upload, and wrong GSTIN as common reasons for missing credit — [Tally](https://tallysolutions.com/gst/gstr-2b-reconciliation-mismatches-how-to-fix/) [Practitioner, Snippet].

**Inverted duty refunds**
- Maximum refund = (inverted turnover x Net ITC / adjusted total turnover) less (tax payable on inverted supplies x Net ITC / ITC on inputs and input services). Net ITC covers input goods only; input services and capital goods are excluded — [CalcGuru](https://calcguru.in/?p=8449) [Practitioner], consistent with [Taxmann citing VKC Footsteps (SC)](https://www.taxmann.com/post/blog/analysis-gst-inverted-duty-structure-itc-refunds-rate-cuts-case-laws/).
- The Rule 89(5) amendment has been held curative and retrospective in Ascent Meditech (SC) — [Taxmann, September 2025](https://www.taxmann.com/post/blog/analysis-gst-inverted-duty-structure-itc-refunds-rate-cuts-case-laws/) [Practitioner].
- The claim is filed in RFD-01 within two years of the return due date, and cannot span two financial years — [CalcGuru](https://calcguru.in/?p=8449) [Practitioner].

**Tools and supplier signals**
- GSTAuditSuite, listed on an ICAI use-case page, covers 2B matching, Section 16(4) time-barred ITC, 16(2)(aa) wrong-period claims, 17(5) and Rule 37 credits, fuzzy invoice numbers, and QRMP vendor classification — [ICAI AI use cases](https://ai.icai.org/usecases_details.php?id=209) [Vendor listing]. Manual reconciliation is put at 3–8 hours per client per month.
- A vendor scorecard using filing punctuality, on-time rate, average lag, and ITC at risk appeared in the search result for that ICAI page, but was not found in the first 100,000 characters read — [ICAI AI use cases](https://ai.icai.org/usecases_details.php?id=209) [Snippet].
- Sovos offers a vendor score based on compliance status — [Sovos](https://sovos.com/in/wiki/knowledge-base/9th-may-2024/) [Vendor, Snippet]. Pazy gives each vendor a compliance score from filing history and alerts on missed filings — [Pazy](https://pazy.io/input-tax-credit-management) [Vendor, Snippet]. Ginesys offers bulk GSTIN status checks and vendor reminder emails — [Ginesys](https://ginesys.in/products/gst-reconciliation) [Vendor, Snippet].
- ClearTax and Zoho Books are listed among GST reconciliation products — [SoftwareSuggest](https://www.softwaresuggest.com/gst-reconciliation-software) [Snippet]. The scores there are user-satisfaction ratings, not supplier ratings.

### Inferences
**Firm T, ITC exposure [Estimate on a Vendor rate]**
- Mid case: ₹36 lakh x 4.2% = ₹1,51,200 at risk. At the vendor's roughly 70% recovery (1.95 / 2.8 = 69.6%): ₹1,51,200 x 70% = ₹1,05,840.
- Range, with both ends assumed: 2% x 50% = ₹36,000; 8% x 70% = ₹2,01,600.
- Small firms may run worse than a large firm's rate because of weaker supplier control. That is a hypothesis.

**Firm T, eligible credit never booked [Placeholder]**: 1% of the pool = ₹36,000 a year. This is the only truly "found" GST line and it has no evidence behind it yet.

**Firm T, Rule 37 [Estimate on assumed inputs]**: if 1.5% of purchases age past 180 days, ₹2.4 Cr x 1.5% = ₹3.6 lakh, ITC = ₹3.6 lakh x 15% = ₹54,000, and six months of interest = ₹54,000 x 18% x 0.5 = ₹4,860. The principal is timing only. The rupee line is small, but it is exact and needs no external data, which makes it a good first demo.

**Firm M, inverted duty refund [Estimate, assumes a genuine structural inversion]**: first term ₹54 lakh (all output inverted); second term ₹25 lakh x (54/60) = ₹22.5 lakh; maximum refund = ₹54 lakh − ₹22.5 lakh = ₹31.5 lakh a year. This is the largest single line in these notes, but it applies only to firms whose input and output rates are structurally different.

**What tools appear to miss for small firms** (inference from product descriptions, not user evidence): the listed tools begin at a purchase register and a CA workflow. A shop with paper bills has no clean register to feed them, and a monthly CA cycle does not act on a 7-day or day-165 trigger. ZenZoo creates the register as a by-product of daily purchasing.

**Supplier rating**: no shared national rating was found; each vendor computes its own. ZenZoo could score suppliers on filing behaviour and on its own 2B-match history.

### Gaps
- Section 16(4) deadline mechanics: the one search on it returned nothing usable. The rule must be taken from the CGST Act and confirmed by a CA before building.
- Blocked credit error rates under Section 17(5): no data found.
- A figure of 72 taxpayers with a ₹155.41 crore 2A vs 3B mismatch appeared in search results, but the page could not be identified. Do not use it until traced.
- Court rulings saying mismatch alone cannot deny ITC appeared without an identifiable page; not relied on here.
- GSTHero, Masters India, and Zoho features were not confirmed. No results or documents covered their supplier-scoring features.
- No user evidence on what small firms actually find missing, because review sites were out of scope.

## September 2025 GST rate rationalisation: effect on stock held

### Takeaway
A rate cut alone does not force ITC reversal, but credit can get stranded. Whether it can be refunded is contested, and the 90% provisional refund route could not be confirmed as notified. As of late 2026 the practical audit question is whether a firm still has an unexplained credit balance.

### Cited Findings
- New rates applied from 22 September 2025 to outward supplies, including existing stock — [TaxGuru, 25 September 2025](https://taxguru.in/?p=989571) [Practitioner].
- If output became wholly exempt, Section 18(4) requires reversal of ITC on stock held, and the balance lapses. On a rate reduction only, ITC stays usable against output tax — [TaxGuru](https://taxguru.in/?p=989571) [Practitioner].
- Refund position, against: where the difference arises from a rate change over time on the same goods, refund is not admissible under Circular 173/05/2022-GST — [Taxmann](https://www.taxmann.com/post/blog/analysis-gst-inverted-duty-structure-itc-refunds-rate-cuts-case-laws/) [Practitioner]; "No refund will be allowed" for accumulated credit — [TaxGuru](https://taxguru.in/?p=989571) [Practitioner].
- Refund position, for: a genuine rate difference between input and output qualifies, while slow sales or stock build-up do not — [CalcGuru](https://calcguru.in/?p=8449) [Practitioner]. A general guide, updated August 2026, says unutilised ITC from inverted duty can be refunded, with 90% provisionally within 7 days, but cites no notification — [Tally](https://tallysolutions.com/gst/how-to-manage-unutilised-input-tax-credit-resulting-from-rate-changes) [Practitioner].
- The Council recommended paying 90% of blocked credits upfront, and as of 3 October 2025 the notifications were described as pending — [TaxGuru](https://taxguru.in/?p=991242) [Practitioner].
- Unsold pre-22 September inventory was estimated at nearly ₹1.5 lakh crore; the author says traders were awaiting manufacturer credit notes or selling at a loss — [TaxGuru](https://taxguru.in/?p=991242) [Opinion estimate, no method given].
- Section 15 and 34 changes on post-sale discounts and credit notes were described as not yet notified at that date — [TaxGuru](https://taxguru.in/?p=991242) [Practitioner].
- The Finance Ministry and consumer affairs department reviewed the 9 September MRP circular, with an adviser quoted on credit accumulating on unsold stock — [Business Standard](https://www.business-standard.com/amp/economy/news/finmin-mca-to-review-sep-9-circular-125091101371_1.html) [Snippet]. A Legal Metrology circular of 18 September eased relabelling, but does nothing for GST already paid — [TaxGuru](https://taxguru.in/?p=991242) [Practitioner].

### Inferences
**Stranded credit example [Estimate on assumed inputs]**: ₹20 lakh of stock bought at 18% carries ₹3.6 lakh of credit. If sold at cost at 5%, output tax is ₹1 lakh, leaving ₹3.6 lakh − ₹1 lakh = ₹2.6 lakh in the ledger. It is usable only against other output tax, and on the stricter reading it is not refundable.

The event is over a year old. A permanent check for a growing credit balance is more useful than a one-off September 2025 report.

### Gaps
- Primary CBIC FAQ and notification text could not be located within the budget, so the for-and-against conflict is unresolved. A CA must settle this before any refund is promised.
- Whether the 90% provisional route was ever notified, and whether the Section 15 and 34 changes were finally notified.
- No data on actual refunds granted, or on the size of stranded balances at MSMEs.

## Payment and channel overcharges

### Takeaway
Marketplace settlement audit is the most crowded category, and vendor loss figures of 2–5% of GMV are unsupported. Claim windows are short, so value depends on running continuously. Card and UPI fee checks are low in rupees.

### Cited Findings
**Marketplaces**
- Without reconciliation, sellers are said to lose "approximately 2% to 5%" of revenue, though the author says they are "not certain of a universal figure" — [Base.com, September 2026](https://base.com/en-IN/blog/payment-reconciliation-for-d2c-brands-in-india/) [Vendor].
- Another vendor claims 2–3% of payment volume, then gives ₹10–15 lakh of *annual* leakage at ₹5 Cr *monthly* GMV — [Terra Insight, April 2026](https://www.terra-insight.com/insights/marketplace-fee-audit-reconciliation-india/) [Vendor]. The figures conflict: 2–3% of ₹5 Cr is ₹10–15 lakh a month.
- eVanik uses a 1% gap as a hypothetical, equal to ₹6 lakh a year on ₹50 lakh monthly revenue — [eVanik, March 2026](https://www.evanik.ai/blog/common-reconciliation-errors-cost-sellers-lakhs) [Vendor].
- eVanik claims "₹1098 Cr+" recovered for clients, with single-client cases of ₹6.8 lakh to ₹1.38 Cr, and automates wrong-commission, excess-shipping, and TCS/TDS variance claims. Pricing is subscription, for example ₹10,000 a quarter for 500 orders — [eVanik](https://www.evanik.ai/reconciliation) [Vendor, unverified].
- Error types and sizes: wrong-category commission ₹20–200 per order; closing fee not reversed on return ₹20–50; fixed fee on cancelled orders ₹5–25 — [Terra Insight](https://www.terra-insight.com/insights/marketplace-fee-audit-reconciliation-india/) [Vendor].
- Claim windows: Amazon SAFE-T 90 days; settlement report availability 90 days — [Terra Insight](https://www.terra-insight.com/insights/marketplace-fee-audit-reconciliation-india/) [Vendor]. Amazon self-service 90 days; Flipkart return discrepancies 14 days after receipt — [Base.com](https://base.com/en-IN/blog/payment-reconciliation-for-d2c-brands-in-india/) [Vendor]. An 18-month Amazon reimbursement window also appeared in the search results, on a page not identified; verify in Seller Central.
- Other tools: [BUSY Recom](https://busy.in/ecommerce-reconciliation/), [Ease Commerce](https://easecommerce.in/solutions/payment-reconciliation-management) [Vendor, Snippet].

**TCS and TDS**
- Sources conflict on TCS: 1% in the body and 0.5% in the summary card of the same article — [Terra Insight](https://www.terra-insight.com/insights/marketplace-fee-audit-reconciliation-india/); 1% — [Base.com](https://base.com/en-IN/blog/payment-reconciliation-for-d2c-brands-in-india/). Do not hardcode either.
- TCS computed on gross value including GST is said to cost 0.1–0.3% of order value — [Terra Insight](https://www.terra-insight.com/insights/marketplace-fee-audit-reconciliation-india/) [Vendor].

**Payment fees**
- As of 15 September 2026, UPI and RuPay debit payments up to ₹2,000 carry no charges, and the government had not decided on higher-value payments — [Vision IAS summarising The Hindu](https://visionias.in/current-affairs/upsc-daily-news-summary/article/2026-09-15/the-hindu/economy/no-charges-on-upi-transactions-up-to-rs-2000-govt-yet-to-decide-on-mdr-for-higher-value-payments) [Secondary].
- MDR applies to RuPay credit card payments via UPI above ₹2,000 from 1 June 2026 — [Canara Bank notice](https://www.canarabank.bank.in/documents/d/guest/mdr-on-rupay-credit-card-on-upi-payments) [Official bank notice, Snippet]; typically 1.1–2% — [Razorpay](https://razorpay.com/blog/?p=27317) [Vendor, Snippet].
- One site claims 0.4% UPI MDR from 15 October 2026 — [Shopappy](https://shopappy.com/news/policy-regulation/india-upi-mdr-october-15-no-delay) [Snippet]. It is uncorroborated and conflicts with the September report, so it should not be used.

**Courier**
- Shiprocket allows disputes within 7 days (its terms say 7 working days, so the page is inconsistent); after that the courier's weight is auto-accepted, and images from all three dimensions are required — [Shiprocket](https://www.shiprocket.in/knowledgebase/weight-dispute-manager) [Vendor].
- Overcharges of ₹5–30 per order are said to total ₹25,000–1.5 lakh a month across 5,000 orders — [Base.com](https://base.com/en-IN/blog/payment-reconciliation-for-d2c-brands-in-india/) [Vendor].
- BUSY sells matching of courier invoices against manifests for weight, zone, and duplicate errors — [BUSY](https://busy.in/ecommerce-reconciliation/shiprocket--delhivery-shipping-reconciliation-match-invoices--catch-overcharges) [Vendor, Snippet].

### Inferences
**Firm E, marketplace [Estimate]**
- Vendor view: ₹6 Cr x 2–5% = ₹12–30 lakh a year. Treat this as an upper-bound marketing claim.
- Conservative view, assumed: ₹6 Cr x 0.5% found x 50% won = ₹1.5 lakh; ₹6 Cr x 1% found x 70% won = ₹4.2 lakh.

**Firm E, courier [Placeholder]**: 1,500 shipments x 5% wrongly charged x ₹40 = ₹3,000 a month, or ₹36,000 a year. At 50% won, ₹18,000.

**Card fees [Placeholder]**: ₹30 lakh of card volume x 0.3% charged above the contracted rate = ₹9,000 a year. This is a low priority as a headline item.

Marketplace audit is a poor differentiator on its own because eVanik and BUSY already sell it. It is useful only as one line in a combined audit. Many ZenZoo offline traders will not have this data at all.

### Gaps
- Swiggy and Zomato restaurant commission and fee errors: no source found.
- No independent audit of marketplace error rates, and no data on dispute win rates.
- Income-tax TDS on e-commerce (Section 194O) was not covered in any source read.
- Delhivery's own dispute process: not found.
- Payment gateway settlement error rates: not found.

## Government schemes left unclaimed

### Takeaway
No national figure for unclaimed subsidy was found. Awareness gaps are documented only in small academic studies. Most of this category needs source collection before a matching engine can be sized, and several schemes returned no data at all.

### Cited Findings
- Over 7.83 crore MSMEs are registered on Udyam — [New Kerala, June 2026](https://www.newkerala.com/news/a/783-crore-msmes-register-udyam-portal-create-3450-563.htm) [Snippet, headline level].
- PM Vishwakarma reportedly supported 5,46,808 micro-projects with ₹47.0bn of assistance as of 31 January 2026 — [Indian Bank MSME Observer, February 2026](https://www.indianbank.in/wp-content/uploads/2026/02/IND-MSME-Observer_Newsletter_Feb_2026.pdf) [Snippet].
- A study of 396 MSME entrepreneurs notes that potential owners are mostly unaware of how to use these schemes — [IJISS](https://ojs.trp.org.in/index.php/ijiss/article/download/4540/7620) [Academic, Snippet]. A Nagaon (Assam) study reports a gap in awareness, access, and use — [PDUAM Tulungia journal](https://pduamtulungia.co.in/upload/journal/1777886814.pdf) [Academic, Snippet].
- A CII Telangana panel convenor said units are meant to get first-line credit under CGTMSE, but that this is not happening — [BizzBuzz](https://bizzbuzz.news/State/Telangana/govts-mse-support-schemes-lost-in-implementation-maze-1331719) [Single opinion, Snippet].
- A commercial survey pitch cites low visibility, intermediary knowledge gaps, and documentation complexity, with no measured results — [Ken Research](https://www.kenresearch.com/survey/msme-government-scheme-awareness-survey) [Vendor].
- Odisha excludes units with contract demand above 750 KVA from its MSME electricity duty exemption, showing how state benefits carry narrow eligibility rules — [Odisha government](https://ga.odisha.gov.in/sites/default/files/2024-01/269.pdf) [Official, Snippet; page attribution likely but not confirmed].

### Inferences
- Reach ratio, not a take-up gap: 5,46,808 / 7.83 crore = 0.70% of Udyam registrants. The denominator is wrong for a real gap because PM Vishwakarma covers only 18 traditional trades.
- **How a matcher could work (design proposal, non-AI core)**: a rules table keyed on Udyam class, state, district, sector code, investment, loan and machinery purchases, export flag, and caste or gender category where relevant. AI would be used only to turn scheme PDFs into draft rules, with human review.
- A matcher should show "you may qualify, here is the document list" and should not promise an amount. Subsidies are discretionary, and many need action before the investment is made, which ZenZoo's purchase history would only reveal after the event. That timing limit is an assumption to verify per scheme.

### Gaps
- RoDTEP and duty drawback: no data returned.
- CLCSS current status, ZED benefits, state capital and interest subsidies, and power tariff concessions: no data returned. These cannot be sized.
- PMEGP sanction and utilisation: e-Utthaan tables appeared, but without a reporting period, so they are not usable. A 10.84 lakh units figure and a ₹4,500 crore 2026–27 allocation appeared without an identifiable page.
- PM Vishwakarma "about three million" registrations appeared from a page that could not be identified.
- The February 2024 Lok Sabha statement on closed MSMEs could not be tied to a specific document.

## Electricity bill leakage

### Takeaway
Schedules are public and the arithmetic is exact, so this suits an upload-a-bill check. It applies mainly to high-tension connections, varies by state, and most gains are future savings rather than refunds. No prevalence data was found.

### Cited Findings
- Kerala HT-I(A) industry, 1 April 2025 to 31 March 2027: demand ₹420/kVA, energy ₹6.25/kWh. HT-IV(A) commercial: demand ₹500/kVA, energy ₹6.90/kWh up to 30,000 units — [KSEB tariff](https://kseb.in/articledetail/eyJpdiI6Iit5cmlUUVcyYXlESnIxeFNZajlTRkE9PSIsInZhbHVlIjoiNHpYa2c4WmU4b29wN09yRmVmY0M2Zz09IiwibWFjIjoiYmI1MTY4OGU2YWY0MjMxNmMyNjZlYTYyYWU5ZTFhMTg0NTRhODIxOWU3ZTdlZjE3MGRkMTE5NGRhZDczNzg5OCIsInRhZyI6IiJ9) [Official].
- Same schedule: excess demand costs an extra 50% (excess x demand charge x 0.5); billing demand is the higher of recorded demand or 75% of contract demand; power factor penalty is 0.5% of energy charges per 0.01 below 0.95 and 1% per 0.01 below 0.90; incentive is 0.5% per 0.01 above 0.95 — [KSEB tariff](https://kseb.in/articledetail/eyJpdiI6Iit5cmlUUVcyYXlESnIxeFNZajlTRkE9PSIsInZhbHVlIjoiNHpYa2c4WmU4b29wN09yRmVmY0M2Zz09IiwibWFjIjoiYmI1MTY4OGU2YWY0MjMxNmMyNjZlYTYyYWU5ZTFhMTg0NTRhODIxOWU3ZTdlZjE3MGRkMTE5NGRhZDczNzg5OCIsInRhZyI6IiJ9) [Official].
- Another schedule uses a different structure: 3 paise per unit for each 1% below 90% — [Mundra utility, April 2026](https://gercin.org/wp-content/uploads/2026/03/Tariff-Schedule-of-MUL-w.e.f.-01.04.2026.pdf) [Official, Snippet, port utility not MSME].

### Inferences
All **[Estimate on assumed bill inputs, Kerala HT-I(A) rates]**:
- Power factor: 30,000 kWh x ₹6.25 = ₹1,87,500 energy. At PF 0.88: 5 steps x 0.5% + 2 steps x 1% = 4.5% = ₹8,437.50 a month, or ₹1,01,250 a year. Reaching 0.96 adds a ₹937.50 incentive, so the monthly swing is ₹9,375, or ₹1,12,500 a year. Capacitor cost is not included.
- Excess demand: contract 100 kVA, recorded 120 kVA: 20 x ₹420 x 0.5 = ₹4,200 for each month it happens.
- Over-contracted: contract 200 kVA, recorded 100 kVA, billed at 150 kVA: 50 x ₹420 = ₹21,000 a month, or ₹2,52,000 a year avoidable by lowering contract demand.
- Wrong category, if a factory were billed as commercial: (₹6.90 − ₹6.25) x 30,000 + (₹500 − ₹420) x 100 kVA = ₹19,500 + ₹8,000 = ₹27,500 a month. How often this happens is unknown.

Past penalties are mostly not refundable, so the pitch should say "stop losing", not "get back". A billing error may be recoverable, but no source was found on the process.

### Gaps
- No prevalence data on PF penalties, over-contracted demand, or wrong categories.
- State coverage: only Kerala was read in detail. A national product needs a tariff table per DISCOM.
- Low-tension rules, which matter for most shops, were not found.

## Supplier-side leakage

### Takeaway
Audit benchmarks are old, foreign, and from public or large organisations. No Indian small-firm rate exists, but ZenZoo's purchase data can measure these directly, which matters more than any benchmark.

### Cited Findings
- "Some studies estimate that .1% to 2% of an organization's disbursements are duplicate payments"; the City of Berkeley's own rate was .03% of FY2009 payables — [City of Berkeley audit, 2010](https://berkeleyca.gov/sites/default/files/2022-01/2010-02-09_Item_10_Audit_Over__38_000_in_Duplicate_and_Over_Payments_Recovered.pdf) [Official, Stale, US].
- Texas recovery audits of 12 agencies identified $181,696 in overpayments and recovered $121,784 (67%), with $59,912 disputed. The audit scope covered duplicates, pricing errors, and missed rebates; $90,982 of the recovery was contract rebates not refunded, and $30,802 a pricing reduction not realised — [Texas Comptroller, 2014](https://fmx.cpa.texas.gov/fm/audit/recovery/rpt2014/Recovery_Audit_2014.pdf) [Official, Stale, US].
- Recovery-audit vendors publish dollar outcomes without rates, for example $1.9M for a food and beverage company — [apexanalytix case study](https://www.casestudies.com/company/apexanalytix/case-study/global-food-and-beverage-tripling-recoveries-from-overpayments-and-missed-credits) [Vendor, Snippet].

### Inferences
**Firm T, duplicates [Estimate on Stale foreign rates]**: ₹2.76 Cr x 0.03% = ₹8,280; x 0.1% = ₹27,600; x 2% = ₹5,52,000. The low end is more likely for a small firm that keeps a running supplier ledger, an assumption to test.

**Firm T, placeholders**: short supply and damage claims never raised, 0.5% of ₹2.4 Cr = ₹1,20,000. Unclaimed rebates and schemes, 0.25% = ₹60,000. Price above agreed rate, 0.25% = ₹60,000.

The Texas split is the most useful qualitative pointer: rebates not credited made up about 75% of recoveries ($90,982 / $121,784), far more than duplicates. It is one old US public-sector audit, so it is a hint only.

**Firm T, combined illustrative total**:

| Line | Rupees | Basis |
|---|---|---|
| ITC recoverable | 1,05,840 | Estimate, Vendor rate |
| Eligible credit unbooked | 36,000 | Placeholder |
| Rule 37 interest | 4,860 | Estimate, assumed inputs |
| Duplicates | 27,600 | Estimate, Stale rate |
| Short supply and damage | 1,20,000 | Placeholder |
| Rebates | 60,000 | Placeholder |
| Price variance | 60,000 | Placeholder |
| Card fees | 9,000 | Placeholder |
| **Total** | **4,23,300** | **1.41% of ₹3 Cr turnover** |

About 67% of this total (₹2,85,000 of placeholder lines) has no evidence behind it. It is a model to test, not a claim to publish.

### Gaps
- No Indian accounts-payable leakage study or recovery-audit rate was found.
- No data on trade scheme or brand rebate leakage, short supply, or damage claims.
- No Indian recovery-audit firm or pricing was identified.

## Delayed customer payments (added category)

### Takeaway
This category was not in the brief but fits it well, because it is a statutory right with a government portal and ZenZoo already holds customer ledgers. Recovery is slow, and using it can harm the customer relationship.

### Cited Findings
- Buyers must pay within 45 days of acceptance. Interest is three times the RBI bank rate, compounded monthly. Micro and small enterprises with valid Udyam registration can apply — [MSME Samadhaan](https://samadhaan.msme.gov.in/) [Official].
- Totals shown, with no as-of date: 1,18,395 cases filed, ₹32,649.84 crore payable; 69,016 cases disposed, ₹10,620.97 crore. Among 2,56,892 applications filed after 30 October 2017, 24,240 were mutually settled and 82,097 were rejected — [MSME Samadhaan](https://samadhaan.msme.gov.in/) [Official].

### Inferences
- Disposal by value: 10,620.97 / 32,649.84 = 32.5%. Disposed does not mean paid.
- Average payable per case: ₹32,649.84 crore / 1,18,395 = about ₹27.6 lakh. Rejection rate: 82,097 / 2,56,892 = 32.0%. Mutual settlement rate: 9.4%.
- Worked example [Estimate; bank rate of 6% assumed, verify with RBI]: 18% a year compounded monthly is 1.5% a month. On ₹5 lakh overdue for 6 months past day 45: ₹5,00,000 x (1.015^6 − 1) = about ₹46,720.

### Gaps
- Actual money received through Samadhaan is not published on the page.
- Current RBI bank rate was not verified.

## Insurance

### Takeaway
Under-insurance has hard Indian evidence and ZenZoo's stock value makes it detectable. The product is an alarm before a loss, not recovery after it. GST reversal after a loss is a real extra cost.

### Cited Findings
- In one Delhi High Court matter, underinsurance of 56.53% cut the assessed loss: a deduction of ₹63,10,503 left ₹48,52,397 — [Delhi High Court judgment](https://delhihighcourt.nic.in/app/showFileJudgment/75919082026OMPCOMM3272023_140356.pdf) [Official, Snippet].
- The average clause cuts a stock claim in proportion to sum insured over insurable value, and applies only where cover is below value — [Indus University course material](https://coursecontent.indusuni.ac.in/wp-content/uploads/sites/8/2023/05/Insurance-claim.pdf) [Teaching material, Snippet, Stale].
- In a contrary consumer ruling, the average clause did not apply where the policy had no separate limits and the overall sum insured was adequate — [Business Standard, January 2023](https://www.business-standard.com/article/opinion/no-sub-limits-in-policy-avg-clause-can-t-apply-123012200765_1.html) [Snippet, Stale].
- Maharashtra AAR in *Prime Products* held that ITC on flood-damaged stock must be reversed under Section 17(5)(h), even though the goods could still be sold cheaper; insurance receipts did not remove the duty; timing runs from when the loss was known or recognised — [TaxGuru, October 2026](https://taxguru.in/?p=1093177) [Practitioner report of an AAR, which binds only the applicant].
- Insurers may ask for proof of ITC reversal or a CA certificate — [TaxTMI forum](https://www.taxtmi.com/forum/issue?id=119417) [Forum, Snippet].

### Inferences
- From the Delhi matter: ₹63,10,503 + ₹48,52,397 = ₹1,11,62,900 total loss, of which 43.5% was payable.
- Worked example [Estimate on assumed inputs]: stock at cost ₹50 lakh, sum insured ₹30 lakh, loss ₹10 lakh. Claim = ₹10 lakh x 30/50 = ₹6 lakh, a shortfall of ₹4 lakh.
- GST on the same loss at 18%: ₹1.8 lakh of ITC may need reversing. Whether it can be recovered depends on policy wording.

### Gaps
- Rate of stock claims never filed: no data.
- Whether GST counts in insured value is an open question; one CA's query on it went unanswered in the results.
- MSME under-insurance prevalence: no data.

## Which checks can run as an automatic money audit, and with what data?

### Takeaway
About half the checks can run on ZenZoo's own records within minutes, once data exists. These give exact rupee figures but smaller amounts. The bigger items need GST portal access or uploaded documents. A new customer with no history will see little until purchases are imported.

No mainstream Indian product was found automating these for small firms: duplicate and price variance checks, unraised short-supply and damage claims, trade scheme rebates, delayed-receivable interest, stock against sum insured, electricity bills, and scheme matching. GST reconciliation and marketplace settlement are already crowded. This is what 16 searches found, not proof that no such product exists.

### Cited Findings
- Reconciliation needs the purchase register, GSTR-2B statements, and invoice-level dates and GSTINs — [ICAI AI use cases](https://ai.icai.org/usecases_details.php?id=209) [Vendor listing].
- Marketplace formats differ: Flipkart settled and sales ledgers, Amazon payments and orders reports — [search result](https://www.gonukkad.com/blog/marketplace-settlement-reconciliation-process-in-india) [Vendor, Snippet; page attribution uncertain].

### Inferences
Audit availability below is my assessment based on the modules named in the brief; the ZenZoo schema was not checked. "Competitors" means found in these 16 searches. A blank is not proof that none exists.

| Check | Tier | Data needed | AI? | Competitor found? |
|---|---|---|---|---|
| Rule 37 ageing | 1, own data | Purchase invoices, supplier payments | Non-AI | Yes: GSTAuditSuite, ITC tools |
| Duplicate invoices and payments | 1 | Invoices, payments | Non-AI; fuzzy matching optional | None India-SMB specific found |
| Price above last or agreed rate | 1 | PO, invoice lines | Non-AI | None found |
| Short supply, damage, no credit note | 1 | PO, goods receipt, returns, credit notes | Non-AI | None found |
| Blocked credit tagging | 1 | Expense and purchase category | AI helps classify | Yes: GSTAuditSuite |
| Delayed receivable interest | 1 | Customer ledger, Udyam status | Non-AI | None found |
| Stock value vs sum insured | 1 + input | Batch stock value, policy sum insured | Non-AI; AI reads policy | None found |
| 2B vs books, time-bar, supplier filing | 2, GST data | GSTR-2B, IMS, returns, credentials or file upload | Non-AI | Yes, crowded |
| Stranded ledger credit, inverted duty | 2 | Electronic credit ledger, HSN rates, turnover | Non-AI | Not confirmed |
| Marketplace and courier | 3, uploads | Settlement reports, courier invoices | Non-AI; AI parses formats | Yes: eVanik, BUSY |
| Payment fee check | 3 | Gateway settlement, contract | Non-AI | None found |
| Electricity | 4, documents | Bill PDFs, tariff table | AI reads bills; rules calculate | None found |
| Schemes | 4 | Udyam, state, sector, capex | Rules; AI drafts rules | None found |
| Trade scheme rebates | 4 | Brand circulars, purchase volumes | AI reads circulars | None found |

"Within minutes" is realistic only for Tier 1, and only where records are already in ZenZoo. Tier 2 can be same-day if credentials are shared. The pitch should promise a first report on Tier 1 and label the rest "connect to unlock".

### Gaps
- Whether a GSP or API route to GSTR-2B and IMS is available to ZenZoo, and at what cost, was not researched.
- ZenZoo schema fit for goods receipt, credit notes, and policy data was not checked.

## Is success-fee pricing allowed or common in India?

### Takeaway
A chartered accountant generally cannot charge contingent fees, apart from listed exceptions. A software company is probably not bound by that rule, but this needs legal confirmation. The one Indian tool whose pricing was checked (eVanik) uses subscriptions, and no Indian success-fee example was found. US public-sector recovery audit has run on contingency.

### Cited Findings
- ICAI material says members are prohibited from accepting remuneration "based on a percentage of the profits or on the happening of a particular contingency such as, the successful outcome of an appeal in revenue proceedings". Exemptions are framed through Regulation 192, covering receivers and liquidators, certain notified management consultancy services, and certain fund-raising services among others — [ICAI Professional Ethics study material, footer June 2021](https://live.icai.org/bos/vcc-2nd-batch-recorded-lectures/pdf/Professional%20Ethics.pdf) [Official body, Stale].
- US public recovery audit: 14% contingency, against an industry average of 20–40% cited in the same report — [Texas Comptroller, 2014](https://fmx.cpa.texas.gov/fm/audit/recovery/rpt2014/Recovery_Audit_2014.pdf) [Official, Stale, US].
- eVanik, the marketplace recovery tool examined, prices by subscription — [eVanik](https://www.evanik.ai/reconciliation) [Vendor].

### Inferences
- A workable structure, for legal review: ZenZoo charges a software subscription or a fee on verified recovery, and any CA is paid a fixed fee separately by the customer. ZenZoo should not share a percentage with a CA.
- Success fees suit marketplace and supplier recoveries, where the money is visibly received. They suit GST less well because credit is taken, not received, and can be reversed later.
- The US 20–40% range is a ceiling for discussion, not an Indian price.

### Gaps
- Current ICAI Code of Ethics text (a 2026 edition exists but was not opened) and whether a non-CA firm is affected.
- Rules for GST practitioners and advocates on contingent fees.
- Evidence of Indian success-fee practice in tax or AP recovery.
- Whether a fee on tax refunds raises its own GST or conduct issues.

## Idea cards

### Takeaway
Rank for the pitch: Payment Clock and Duplicate and Price Guard for a demo within minutes; GST Credit Rescue and Claims Never Raised for the biggest recurring value among traders; Stranded Credit for makers. Competitor status below reflects these 16 searches only.

### Cited Findings
Sources for each card are in the sections above.

### Inferences

**1. GST Credit Rescue**
- Owner's words: "My CA says some credit didn't come. I don't know which supplier or how much."
- Rupee impact: Firm T: ₹36 lakh x 4.2% x 70% = ₹1,05,840 a year, range ₹36,000–₹2,01,600. [Estimate, Vendor rate]
- AI: Non-AI matching; AI optional for messy invoice numbers.
- Competitors: Yes, crowded (GSTAuditSuite, Pazy, Sovos, Ginesys). High confidence. Supplier score built from ZenZoo's own data: not seen.
- Data: Purchases, GSTR-2B, IMS status, supplier GSTINs.
- Pitch: "See which supplier is holding your GST credit, in rupees, before your CA's next visit."

**2. Payment Clock (Rule 37)**
- Owner's words: "I didn't know not paying a supplier for six months would cost me my credit."
- Rupee impact: Firm T: ₹54,000 credit protected, ₹4,860 interest avoided. [Estimate, assumed inputs]
- AI: Non-AI.
- Competitors: Yes in CA tools (GSTAuditSuite); as a day-165 alert inside a shop's daily app, none seen. Medium confidence.
- Data: Purchase invoices and payments only.
- Pitch: "Pay this bill before day 180, or lose ₹X of credit and pay interest."

**3. Stranded Credit Finder**
- Owner's words: "Tax is low now but my credit keeps piling up. Can I get it back?"
- Rupee impact: Firm M: up to ₹31,50,000 a year if genuinely inverted. A trader's stranded example: ₹2,60,000. [Estimate; refund position contested]
- AI: Non-AI.
- Competitors: Not confirmed; no small-firm product was found that estimates this automatically. Low confidence.
- Data: Credit ledger, HSN-level purchases and sales, turnover.
- Pitch: "Your credit ledger has ₹X sitting idle. Here is what your CA can check."

**4. Settlement and Courier Check**
- Owner's words: "Amazon pays me less than I expect and I can't tell why."
- Rupee impact: Firm E: ₹1.5–4.2 lakh [Estimate, assumed]; vendors claim ₹12–30 lakh [Vendor]. Courier ₹18,000 [Placeholder].
- AI: Non-AI rules; AI for report parsing.
- Competitors: Yes (eVanik, BUSY Recom, Ease Commerce). High confidence.
- Data: Settlement, order, and courier files; product weights.
- Pitch: "Every wrong fee flagged before the claim window shuts."

**5. Duplicate and Price Guard**
- Owner's words: "I think we paid that bill twice, and his rate quietly went up."
- Rupee impact: Firm T: duplicates ₹8,280–₹27,600 [Estimate, Stale]; price variance ₹60,000 [Placeholder].
- AI: Non-AI; AI optional for fuzzy matching and bill reading.
- Competitors: None found for Indian small firms. Low confidence, because this search was not exhaustive.
- Data: POs or last purchase rate, invoice lines, payments.
- Pitch: "Same bill, higher rate, paid twice: found in your own records."

**6. Claims Never Raised**
- Owner's words: "Goods came short or broken, I told the salesman, and nothing happened. Scheme money never came either."
- Rupee impact: Firm T: ₹1,20,000 short and damaged, ₹60,000 rebates. [Placeholder]. Texas audit suggests rebates can dominate recoveries. [Stale, US]
- AI: Non-AI for receipts; AI to read brand scheme circulars.
- Competitors: None found. Low confidence.
- Data: PO, goods receipt, returns, credit notes, scheme circulars.
- Pitch: "Your suppliers owe you ₹X. Here are the claims, ready to send."

**7. Power Bill Doctor**
- Owner's words: "The bill keeps going up and there are charges I don't understand."
- Rupee impact: Kerala HT example: ₹1,12,500 a year on power factor; ₹2,52,000 a year on over-contracted demand. [Estimate, assumed bill]
- AI: AI reads bills; rules calculate.
- Competitors: None found. Low confidence.
- Data: 12 months of bills, DISCOM tariff table.
- Pitch: "Upload one bill and see what you can stop paying."

**8. Insurance Gap Alarm**
- Owner's words: "I have insurance, so I'm covered, right?"
- Rupee impact: ₹50 lakh stock, ₹30 lakh cover, ₹10 lakh loss: ₹4 lakh shortfall. Real case: only 43.5% of a ₹1.12 Cr assessed loss survived the underinsurance cut. [Estimate; court record seen as Snippet]
- AI: Non-AI check; AI reads the policy.
- Competitors: None found. Low confidence.
- Data: Stock value by location, sum insured, policy terms.
- Pitch: "Your stock is worth more than your cover. A fire would pay you only ₹X."

**9. Scheme Matcher**
- Owner's words: "Everyone says there are subsidies. Nobody tells me which one is for me."
- Rupee impact: Cannot be sized; no utilisation data found.
- AI: Non-AI rules; AI drafts rules from scheme PDFs.
- Competitors: None found. Low confidence.
- Data: Udyam, state, sector, capex, loans.
- Pitch: "Check which government benefits your business may qualify for."

**10. Late Payment Claim**
- Owner's words: "Big customers pay after 90 days and I just accept it."
- Rupee impact: ₹5 lakh overdue 6 months: about ₹46,720 of interest, assuming a 6% bank rate. [Estimate]
- AI: Non-AI; AI optional for drafting the notice.
- Competitors: None found. Low confidence.
- Data: Customer ledger, delivery dates, Udyam status.
- Pitch: "The law says your buyer owes you interest. Here is how much."

### Gaps
- All "none found" labels need a targeted competitor check, because review sites were out of scope and the search budget was spent across many topics.
- Every Placeholder needs replacing with measured rates from a pilot on real customer data.
