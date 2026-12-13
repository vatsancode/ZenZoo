# Production cost, true margin and competitor feature gaps for small Indian manufacturers

State of knowledge: November 2026. Search budget used: 16 of 16 web searches, plus direct page fetches of vendor and government pages. Reddit, G2 and Capterra were not attempted.

**How to read these notes.** Evidence labels: **[HARD]** = government data, statute, or listed-company disclosure. **[VENDOR]** = a software vendor, lender or consultant writing about its own product or market. **[ESTIMATE]** = my own arithmetic on stated assumptions. "Not found" always means **not found in a limited search**. It does not mean the product lacks the feature. Anything from before 2024 is marked **[possibly stale]**.

**Reference factory used for every rupee estimate (all figures are my assumptions, not data; replace them with real numbers):** annual sales Rs 3,00,00,000; materials 60% = Rs 1,80,00,000; labour 10% = Rs 30,00,000; electricity 4% = Rs 12,00,000. Estimates overlap, so do not add them together.

## Do owners know their true cost and margin per product?

### Takeaway
Practitioners consistently say most small manufacturers do not know true per-product cost, but I found no survey that measures it, and no figure for how often goods are sold below real cost. The evidence is anecdotal or vendor-written, and the strongest hard example is a large listed company, not an MSME.

### Cited Findings
- [VENDOR] Tally's March 2026 article says "Most MSMEs don't actually know the real cost of their product"; they typically track raw materials, direct labour and packaging and miss hidden costs — [Tally, 23 Mar 2026](https://tallysolutions.com/smart-moves/expert-insights/whats-the-real-cost-of-your-product-a-behind-the-scenes-look-at-pricing-strategy/)
- [VENDOR, single anecdote] One founder's margin fell from 28% on paper to about 6% once full landed cost was calculated — [Tally](https://tallysolutions.com/smart-moves/expert-insights/whats-the-real-cost-of-your-product-a-behind-the-scenes-look-at-pricing-strategy/)
- [VENDOR, single anecdote] One business priced in 2% wastage while actual wastage was 8%, which erased its margin; a 20% margin without buffers may deliver only 5-10% — [Tally](https://tallysolutions.com/smart-moves/expert-insights/whats-the-real-cost-of-your-product-a-behind-the-scenes-look-at-pricing-strategy/)
- [Practitioner, no numbers] A furniture MSME sold one product at a loss because of wrong cost allocation; many MSMEs lack proper costing systems. A food unit had 8% packaging wastage against a 3% norm. A foundry used 12% more electricity than norms — [CMA Hemender Soni, TaxGuru, 25 Aug 2025](https://taxguru.in/?p=982541)
- [Academic, snippet only] A Gujarat study reports that many automotive engineering SMEs still use outdated costing methods because they lack resources and training — [Global Journal of Research in Management](https://publishingindia.com/archive/gjrim/the-hurdle-to-implementation-of-abc-in-automotive-engineering-msme-units-in-gujarat)
- [HARD, but large company] Ramkrishna Forgings reported an inventory shortfall of about Rs 270 crore (Rs 27,074.69 lakh). Stated causes include delayed production reporting, reliance on BOM estimates instead of actual consumption, and improper scrap accounting — [DSIJ report of company filing, 15 Jun 2025](https://insights.dsij.in/appmindshare/2nd-largest-forging-player-in-india-reports-rs-270-crore-inventory-shortfall-following-joint-fact-finding-review-49918)
- [Context] Many MSMEs say they cannot pass higher costs to customers in competitive markets, so any cost blind spot comes straight out of margin — [KNN, 14 Apr 2026](https://knnindia.co.in/news/newsdetails/economy/steel-rubber-chemical-prices-surge-amid-west-asia-conflict-hit-manufacturing-clusters)
- [VENDOR docs] What real-time costing does in software today: ERPNext can update BOM cost automatically from latest prices — [ERPNext BOM docs](https://docs.frappe.io/erpnext/user/manual/en/bill-of-materials). Katana says tasks, materials and costs "update in real time" — [Katana features](https://katanamrp.com/features/). Tally expects users to set standard rates themselves from recent invoices and update them often during inflation — [Tally, 30 Jul 2026](https://tallysolutions.com/tally/job-costing-material-consumption-analysis-tallyprime/)

### Inferences
- The Ramkrishna case matters because it shows that even a company on SAP lost control by trusting BOM estimates. Software that deducts stock by BOM ("backflush") hides the loss, so a small-factory product must capture actual issues and actual output.
- Real-time costing is available in some tools, but in the pages I read it updates the planned cost. I did not find any tool that pushes actual batch cost to the point of sale.

### Gaps
- No published survey of what share of Indian MSMEs cost by estimate. No search result gave one.
- No figure for how often products are sold below real cost.
- No measured before-and-after study of real-time batch costing at Indian MSME scale.

## Yield and wastage: BOM versus actual, theft, process loss, and quantified payback

### Takeaway
The method for catching material loss is well documented, and public results are positive, but MSME-level payback figures are thin and partly unverifiable. The credible numbers are single-firm percentages and programme totals. There is no published Indian case that isolates shop-floor theft at a small factory.

### Cited Findings
- [HARD, ministry figures via KNN] As of 7 Jul 2026, ZED had over 6.67 lakh certified MSMEs, 6,700 Silver, 4,800 Gold, about 9.49 lakh registrations, and over Rs 913 crore in assistance — [KNN, 4 Aug 2026](https://knnindia.co.in/news/newsdetails/msme/over-667-lakh-msmes-receive-zed-certification-women-owned-units-get-100percent-subsidy). The article does not separate the Bronze count from the total
- [Reported by named firms, no baseline given] Finex Industries (Nashik, Silver): 11% reduction in cost of poor quality, 10% reduction in rework, 1% reduction in defects. Concept Clothing (Jalandhar, Silver): 4% reduction in rejection, 7.4% reduction in rework, 50% reduction in mean time to repair, 80% reduction in workplace incidents — [KNN](https://knnindia.co.in/news/newsdetails/msme/over-667-lakh-msmes-receive-zed-certification-women-owned-units-get-100percent-subsidy)
- [Lender blog; footnote not visible, so unverified] Lean scheme: 347 pilot MSMEs, over Rs 98 crore saved, up to 27% productivity gain, 73% fewer defects. Jamnagar brass units: 40% less inventory, 70% less material transport — [Protium, 4 Jun 2025](https://protium.co.in/98-36-crore-saved-73-percent-fewer-defects/)
- [ESTIMATE] Rs 98,00,00,000 / 347 units = about Rs 28.2 lakh per unit. The period is unknown and these are pilot units, so treat it as an upper bound and not as typical
- [HARD, snippet only, possibly stale] Completed Lean clusters reported savings above Rs 60 crore. The page itself returned 404 when fetched, so I saw only the search snippet — [QCI note on LMCS](https://nabet.qci.org.in/eiafile/Note%20on%20LMCS%20Scheme%20(1).pdf)
- [HARD] The MSME Competitive LEAN scheme covers up to 90% of implementation cost, with a maximum of Rs 1,08,000 at intermediate and Rs 2,16,000 at advanced level. Its provisions were stated as valid until 31 Mar 2026, and no extension is mentioned on a page last updated 22 Oct 2026 — [Invest India](https://www.investindia.gov.in/blogs/revving-competitiveness-indian-msmes-msme-competitive-lean-scheme)
- [Practitioner method] BOM reconciliation: standard 1.20 kg per piece; 10,000 good plus 300 rejects gives 12,360 kg standard; net issues 12,850 kg; gap 490 kg, about 4%. Warning signs of unrecorded loss include issues never credited back, scrap recorded far below norm, and scrap sales that do not match scrap produced. A gap recurring across periods is a control matter — [Patron Accounting, 19 Aug 2026](https://www.patronaccounting.com/blog/bill-of-materials-vs-actual-issue)
- [Practitioner] Abnormal waste is expensed in the period under AS 2 and Ind AS 2, while normal loss stays in the cost of good units — [Patron Accounting](https://www.patronaccounting.com/blog/bill-of-materials-vs-actual-issue). The article notes this point was pending sign-off

### Inferences
- About 4% (the worked example) and 2% against 8% (the Tally anecdote) are illustrations, not benchmarks. I still use 4% as the exposure in Card 1, labelled as an assumption.
- Government programmes prove that owners will accept outside help on waste when it is subsidised, not that they will pay for software. The scheme's possible expiry on 31 Mar 2026 may leave an opening for a low-cost self-serve tool, but this is unconfirmed.

### Gaps
- No Indian case study isolating theft of raw materials at a small factory. The only trace is a job advert mentioning pilferage checks, which is not evidence of size.
- The widely repeated "ZED saves up to 20%" could not be traced to any QCI study in my search; do not use it.
- No QCI or NPC dataset with average rejection reduction or rupee payback per unit was found.
- Whether the LEAN scheme was extended after March 2026: not found.

## Job work: GST ITC-04, material out and back, shortage, paying job workers

### Takeaway
The compliance rules are clear and carry real money risk. Tally, ERPNext, Odoo, BUSY and TranZact all handle sending material out, but I did not find any tool in this search that combines an ITC-04 file, a one-year deadline timer, shortage recovery and the job worker's payment.

### Cited Findings
- [Lender blog summarising law; check statute before relying] ITC-04: turnover above Rs 5 crore files half-yearly (25 Oct 2026 and 25 Apr 2027); up to Rs 5 crore files yearly (25 Apr 2027). The principal files, whatever its size. Reported: job worker GSTIN, HSN, quantities, dates — [Oxyzo, FY 2026-27](https://www.oxyzo.in/resources/blogs/itc-04-filing-process-benefit-exemption-and-penalties)
- Inputs must return within 12 months and capital goods within 3 years of dispatch. Otherwise it is a deemed supply, with ITC reversal and interest — [Oxyzo](https://www.oxyzo.in/resources/blogs/itc-04-filing-process-benefit-exemption-and-penalties)
- Penalty up to Rs 25,000 under Section 125 and 18% interest on wrongly availed ITC; ITC-04 errors can only be corrected in the next period — [Oxyzo](https://www.oxyzo.in/resources/blogs/itc-04-filing-process-benefit-exemption-and-penalties)
- ICAI published a June 2026 handbook on job work under GST — [ICAI handbook, 4th ed.](https://d23z1tp9il9etb.cloudfront.net/download/pdf26/Handbook%20on%20Job%20Work%20under%20GST_June%20(4th)%202026%20Edition.pdf)
- [VENDOR docs] TallyPrime records job work out and in orders, Material Out and Material In vouchers, and pre-closing of orders; the page does not mention ITC-04, shortage or batches — [Tally help](https://help.tallysolutions.com/?p=102750)
- [VENDOR docs] ERPNext subcontracting transfers material to the supplier's warehouse and can consume by BOM even with no transfer recorded — [ERPNext subcontracting](https://docs.frappe.io/erpnext/user/manual/en/subcontracting)
- [VENDOR docs] Odoo supports subcontracted BOMs and resupply of components — [Odoo docs](https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/manufacturing/subcontracting.html)

### Inferences
- ERPNext's BOM-based consumption repeats the hidden-loss problem at the job worker's site: if the setting consumes by BOM, shortage never shows.
- The one-year timer is simple to build and has direct rupee consequences, which makes it an easy feature to explain to owners.

### Gaps
- What the June 2026 ICAI handbook changed in ITC-04 ("rationalised" was mentioned in a summary): not read in detail.
- Whether Tally, BUSY, ERPNext or Marg produce a ready ITC-04 file: not found on the pages I read. Absence on those pages is weak evidence.
- No data on how often Indian job workers return material short.

## Labour: piece-rate wages, contractor bills and shop-floor attendance

### Takeaway
Piece-rate is poorly served: payroll tools treat it as a custom component, and PagarBook comes closest. None of the sources links piece output to batch cost. The labour codes make wage records more important.

### Cited Findings
- [VENDOR comparison; Petpooja sells a competing product, Attendo] No tool is described as having native piece-rate pay. PagarBook has work-basis tracking and suits 12-18 workers. Attendo, Zimyo and Zoho Payroll use custom components. greytHR needs manual setup. Zimyo's base is Rs 4,000/month with a 50-employee minimum. PF goes wrong if piece income is classified as bonus — [Petpooja blog, updated 17 Aug 2026](https://blog.petpooja.com/industry-business-guides/payroll-software-textile-garment-shops-india/)
- [Legal commentary] The Ministry's notification of 21 Nov 2025 brought the labour codes into force, with some provisions awaiting commencement and rules still being finalised — [Bar and Bench, 25 Mar 2026](https://www.barandbench.com/leading-questions/indias-new-labour-codes-a-concise-overview-of-changes-implementation-and-impact)
- [VENDOR] Basic, DA and retaining allowance must be 50% or more of total pay, with excess exclusions added back — [Mewurk, 8 Apr 2026](https://www.mewurk.com/blog/50-percent-wage-rule-labour-code-payroll-compliance)
- [VENDOR doc] Tally lets users tag daily wages to a job cost centre by hand — [Tally](https://tallysolutions.com/tally/job-costing-material-consumption-analysis-tallyprime/)

### Inferences
- The gap is not payroll but the link: pieces counted, by whom, on which batch, at what rate, and whether the rejected pieces were paid for.

### Gaps
- A search summary said the Code on Wages (Central) Rules 2026 came into force on 8 May 2026, but I could not confirm that on a page I read; verify before use.
- No evidence on overpayment rates for piece work or on contractor bill disputes.
- No matrix-tool evidence of contractor bill handling.

## Machine and energy: OEE, power per unit, low-cost IoT, and whether small plants pay

### Takeaway
Energy savings at small plants have the best government evidence, with payback around 1-2 years on equipment. Per-machine OEE software appears priced above what a small plant can justify, while a per-section energy meter looks cheap. I found no evidence that small plants actually pay for Infinite Uptime, Altizon or Zetwerk-style products.

### Cited Findings
- [HARD, possibly stale: to 2017] GEF-UNIDO-BEE programme: over 400 MSME projects, more than 8,500 TOE per year, Rs 3,802 lakh per year saved — [BEE, posted 25 Nov 2019](https://udit.beeindia.gov.in/?p=9295)
- [ESTIMATE] Rs 38,02,00,000 / 400 = about Rs 9.5 lakh per project per year. "Over 400" means this is a ceiling; the programme picked willing units
- [HARD, snippet only; PDF returned 404, date not seen, possibly stale] Mehram Industries turning machine: 88% lower specific energy; arithmetic check: Rs 5,72,670 / Rs 4,14,658 = 1.38 years payback, against 1.90 projected — [BEE post-implementation report](https://beeindia.gov.in/sites/default/files/Mehram%20Industries.pdf)
- [Listing prices; contents unclear] A machine efficiency monitor at Rs 15,000 per piece — [IndiaMART, Bengaluru](https://m.indiamart.com/getinsolution/machine-efficiency-monitoring-system.html). A universal OEE system at Rs 50,000 per piece, with a vendor claim of 5-15% OEE gain — [IndiaMART, Pune](https://m.indiamart.com/proddetail/oee-intelligent-machine-performance-loss-monitoring-system-2857218652030.html)
- [Component seller] ESP32 or Arduino systems Rs 2,000-10,000; PLC-based Rs 20,000-1,00,000; industrial Rs 1-10 lakh — [Zbotic, 1 Apr 2026](https://zbotic.in/cnc-machine-monitoring-oee-and-production-tracking/)
- [Vendor, non-India] OEE software at $30-150 per machine per month plus $200-2,000 hardware — [TeepTrak](https://teeptrak.com/en/best-oee-software-small-manufacturers/)
- [VENDOR price reference; the product targets rentals and hostels, not factories] Prepaid three-phase smart submeter Rs 5,950 plus Rs 75 per meter per month — [Qube](https://qube.eco/pricing)
- [Academic] NITK developed a low-cost current-sensing IIoT system for MSME productivity monitoring — [NITK repository](https://idr.nitk.ac.in/handle/123456789/28529)

### Inferences
- Electricity per unit, by meter and by batch, is likely a better first step than OEE. It needs no machine integration and the bill is already a rupee number.
- OEE should stay out of the first version. Manual downtime reasons on a phone are the cheapest version if it is ever needed.

### Gaps
- Infinite Uptime and Altizon customer size and pricing: not found. The only Altizon result concerned a non-profit, and infiniteuptime.com redirected to a domain sale page, so I did not reach their site.
- Zetwerk's role in IoT for small factories: not found.
- A search summary quoted OEE at Rs 6,000-18,000 per machine per month, but the source page could not be confirmed. If true, 20 machines cost Rs 14.4-43.2 lakh a year (20 x 6,000 x 12 and 20 x 18,000 x 12), more than the reference factory's entire Rs 12 lakh power bill. Treat as unverified.
- Typical OEE at Indian small shops: not found.

## Raw-material price alerts and forward buying

### Takeaway
Price feeds exist as standalone apps by commodity, and input-cost shocks are real in 2026. I found no tool that turns a price change into a re-costed BOM, a margin alert and a buying decision in one place.

### Cited Findings
- [Press, 2026] Steel up nearly Rs 3,000 per tonne over a year; input costs up 15-20% in some sectors; Ludhiana clusters affected; many MSMEs cannot pass on costs — [KNN, 14 Apr 2026](https://knnindia.co.in/news/newsdetails/economy/steel-rubber-chemical-prices-surge-amid-west-asia-conflict-hit-manufacturing-clusters)
- [VENDOR] Polymerupdate sends alerts and proprietary price assessments for polymers — [App Store listing](https://apps.apple.com/app/id558166905)
- [VENDOR] OfBusiness offers live prices plus credit for steel, aluminium, polymers and chemicals — [OfBusiness](https://fe.ofbusiness.com)
- [Press] Source.One is digitising industrial raw-material buying for small manufacturers — [Indian Startup News](https://indianstartupnews.com/stories/sourceone-is-digitising-industrial-raw-materials-procurement-for-10000-indian-manufacturers-9087809)
- [VENDOR doc] ERPNext can auto-update BOM cost, the nearest piece of the chain — [ERPNext](https://docs.frappe.io/erpnext/user/manual/en/bill-of-materials)

### Inferences
- Re-costing from the owner's own last purchase bills needs no external price feed, and ZenZoo already has purchase data. Start there. Forecasting and forward buying should come later and carry a warning, because a wrong forward buy loses money.

### Gaps
- Price of these feeds for small buyers: not found.
- Any evidence that small manufacturers forward-buy profitably: not found.

## Competitor feature matrix

### Takeaway
On this limited evidence, production and BOM are widely covered, but yield variance, dead-stock action and supplier-level credit leakage are rarely documented. Only Odoo, Ginesys, GoFrugal and Petpooja clearly documented retail and production together, and each has a limit.

### Cited Findings

**Cell code: status / evidence / confidence.** Status: **Y** documented; **P** partial or adjacent; **NF** not found in a limited search. Evidence: **V** vendor page read; **S** search snippet only; **T** third-party page. Confidence: **H / M / L**.

**Important caveat:** I read about one to three pages per vendor. I ran no dedicated search for dealer ordering, dead-stock actions or profit-by-product, so **NF in those three columns is especially weak** and should be checked by hand before any claim of "no competitor offers this".

| Product | Production / BOM | Batch costing | Yield variance | Job work | Dealer ordering | Credit recovery automation | Dead-stock actions | GST credit leakage detection | Profit by product | Retail + mfg in one system | Offline | AI |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| TallyPrime | Y/V/H | P/V/M (per job) | P/V/M (manual standards) | Y/V/H | NF | NF | NF | P/T/M (2B match) | P/V/M (per job) | NF | P/V/M (local data, inferred) | NF |
| Zoho Inventory + Books | P/V/M (composite) | P/V/M (batch, no cost) | NF | NF | P/V/L (customer portal) | P/V/H (reminders) | NF | P/T/M (2B match) | NF | NF | NF | Y/V/H (Zia, scan) |
| Vyapar | Y/V/H | P/V/M (per item) | NF | NF | NF | P/V/M (reminders) | NF | P/T/L (TaxOne, ownership unclear) | NF | P/V/M | NF | NF |
| myBillBook | NF (undated user request for it) | NF | NF | NF | NF | NF | NF | NF | NF | NF (POS on Pro Max) | NF | NF |
| Marg | P/S/L (formulation) | NF | NF | NF | P/S/M (salesman app) | NF | NF | NF | NF | NF | NF | NF |
| BUSY | Y/V/H (Standard+) | P/V/M (batch, no cost) | NF | Y/V/M | NF | NF | NF | P/V/M (2A/2B match) | NF | NF | Y/V/M (Enterprise) | NF |
| ERPNext | Y/V/H | P/V/M (auto BOM cost) | P/V/H (process loss, scrap) | Y/V/H | NF | NF | NF | NF | NF | NF | NF | NF |
| Odoo | Y/V/H | NF | NF | Y/V/H | NF | NF | NF | NF | NF | Y/V/H (all apps) | NF | NF |
| TranZact | Y/V/H | P/V/M (Scale+ batch) | P/V/M (AI image tracking) | P/V/M | NF | P/V/M | NF | NF | NF | NF | NF | Y/V/H |
| Katana (non-India) | Y/V/H | P/V/M | NF | P/V/M (no GST seen) | NF | NF | NF | NF | NF | NF | NF | NF |
| Ginesys | P/V/M | NF | NF | NF | P/V/L (wholesale) | NF | NF | NF | NF | Y/V/M | P/V/L (desktop POS) | P/V/L (page named only) |
| Unicommerce | NF | NF | NF | NF | P/V/L (B2B orders) | NF | NF | NF | NF | NF (POS by integration) | NF | NF |
| Petpooja | P/V/H (recipes, food) | NF | P/V/M (65% customer claim) | NF | P/V/M (central kitchen) | NF | NF | NF | NF | Y/V/H (food only) | NF | NF |
| GoFrugal | Y/V/H (food, sweets) | P/V/M | P/V/M (waste tracking) | NF | NF | NF | P/V/M (expiry reports, billing block) | NF | NF | Y/V/H (food only) | Y/V/H | NF |

**Sources by row:**
- TallyPrime: [manufacturing page](https://tallysolutions.com/accounting-software/manufacturing-accounting-software); [small manufacturers](https://tallysolutions.com/accounting/tallyprime-small-manufacturers-gst-production-payroll/); [job costing](https://tallysolutions.com/tally/job-costing-material-consumption-analysis-tallyprime/); [job work](https://help.tallysolutions.com/?p=102750); [2B review](https://www.aiaccountant.com/blog/gstr-2b-reconciliation-tools-overview-663ca); [local data, cost](https://tallysolutions.com/business-guides/tallyprime-total-cost-of-ownership-india/)
- Zoho: [Inventory pricing](https://www.zoho.com/in/inventory/pricing/); [features](https://www.zoho.com/in/inventory/features/); [Books pricing](https://www.zoho.com/in/books/pricing/); [2B review](https://www.aiaccountant.com/blog/gstr-2b-reconciliation-tools-overview-663ca)
- Vyapar: [manufacturing page](https://vyaparapp.in/manufacturing); [2B review](https://www.aiaccountant.com/blog/gstr-2b-reconciliation-tools-overview-663ca), which names "Suvit / Vyapar TaxOne", so this may not be the Vyapar billing app
- myBillBook: [pricing](https://mybillbook.in/pricing); [user request, private on fetch](https://mybillbook.featurebase.app/p/no-manufacturing-and-no-product-and-sub-assembly-bom)
- Marg: [manufacturing page, snippet only because fetch failed](https://margcompusoft.com/manufacturing/general-manufacturing.html); [eOrder](https://margcompusoft.com/eorder_salesman_order_app.html)
- BUSY: [pricing](https://busy.in/pricing); [GSTR reconciliation](https://busy.in/gstr-reconciliation/). Production and job work are "upcoming" on the BUSY Magic POWER plan
- ERPNext: [BOM](https://docs.frappe.io/erpnext/user/manual/en/bill-of-materials); [subcontracting](https://docs.frappe.io/erpnext/user/manual/en/subcontracting)
- Odoo: [pricing](https://www.odoo.com/pricing); [subcontracting](https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/manufacturing/subcontracting.html)
- TranZact: [pricing; column mapping partly inferred from a flattened table](https://letstranzact.ai/pricing); [Factory AI OS](https://letstranzact.ai/solutions/factory-ai-os/os-overview)
- Katana: [features](https://katanamrp.com/features/); [pricing](https://katanamrp.com/pricing/)
- Ginesys: [site](https://www.ginesys.in/); [pricing](https://www.ginesys.in/pricing)
- Unicommerce: [site](https://unicommerce.com/)
- Petpooja: [inventory](https://www.petpooja.com/inventory)
- GoFrugal: [sweet shop](https://cdn-origin.gofrugal.com/restaurant/bakery-software/sweet-shop-pos.html)

**Competitor signal worth watching:** TranZact has moved to letstranzact.ai, brands itself "Factory AI OS", and lists "Track consumption with AI image recognition" — [TranZact](https://letstranzact.ai/solutions/factory-ai-os/os-overview). This is the nearest competitor to a low-effort yield capture idea.

### Inferences
- See the next two sections for combinations and pricing.

### Gaps
- Tally POS, ERPNext POS, Zoho POS and Marg retail were not checked, so "Retail + mfg" NF for them is weak.
- Marg's site failed certificate checks, so its row is snippet-only.

## Pricing in rupees as of 2026

### Takeaway
Pricing has three clear bands: under Rs 10,000 a year for billing with basic BOM, Rs 16,500 to Rs 1 lakh for desktop ERP or SME manufacturing, and Rs 2 lakh to Rs 5 lakh plus for batch-level or retail-production suites. Prices below exclude GST unless stated.

### Cited Findings

| Product | Plan and price | Annual arithmetic [ESTIMATE where calculated] | Evidence / confidence |
|---|---|---|---|
| Vyapar | Manufacturing Pro Rs 833/month, the only plan listing manufacturing | 833 x 12 = Rs 9,996 | [Vendor](https://vyaparapp.in/manufacturing) / M (mobile prices on the page looked wrong) |
| myBillBook | Plus Rs 3,490/yr; Pro Rs 3,990/yr; Pro Max from Rs 570/month | 570 x 12 = Rs 6,840 | [Vendor](https://mybillbook.in/pricing) / M |
| Zoho Inventory | Rs 0 / 999 / 2,299 / 4,999 / 7,499 per month, billed yearly; batch from Premium | 2,299 x 12 = Rs 27,588 | [Vendor](https://www.zoho.com/in/inventory/pricing/) / H |
| Zoho Books | Rs 0 / 749 / 1,499 / 2,999 / 4,999 / 7,999 per month, billed yearly | 749 x 12 = Rs 8,988 | [Vendor](https://www.zoho.com/in/books/pricing/) / H |
| TallyPrime | Silver Rs 22,500; Gold Rs 67,500; rental Rs 750 or Rs 2,250 a month; TSS Rs 4,500 / 13,500 | 22,500 x 1.18 = Rs 26,550 with GST | [Vendor](https://tallysolutions.com/business-guides/tallyprime-total-cost-of-ownership-india/) / H |
| BUSY | Standard Rs 16,500; Enterprise Rs 22,000; Magic Rs 5,000 to Rs 50,000 per 360 days | as listed | [Vendor](https://busy.in/pricing) / H |
| Marg | Manufacturing Edition Rs 42,650; Silver Rs 13,500; Gold Rs 25,200; extra user Rs 3,000 | as listed | [Snippet, garbled](https://margcompusoft.com/manufacturing/general-manufacturing.html) / L |
| ERPNext | Software free; Frappe Cloud from Rs 410/month; implementation extra | 410 x 12 = Rs 4,920 hosting only | [Vendor](https://frappe.io/erpnext/pricing) / M |
| Odoo | Standard Rs 580 or Rs 725; Custom Rs 1,080 or Rs 1,350 per user/month | 5 users: 5 x 725 x 12 = Rs 43,500 (assumed user count) | [Vendor](https://www.odoo.com/pricing) / M (which is yearly and which monthly is unclear) |
| TranZact | Grow Rs 8,333; Scale+ Rs 16,666; Dominate Rs 30,000 a month, billed yearly | Rs 99,996 / Rs 1,99,992 / Rs 3,60,000 | [Vendor](https://letstranzact.ai/pricing) / H |
| Katana | Free up to 30 SKUs; Advantage custom | no rupee price | [Vendor](https://katanamrp.com/pricing/) / H |
| Ginesys | ERP user Rs 7,000 (min 2); Production Rs 7,500 (min 4 ERP users); POS Rs 3,500 (min 2); implementation extra | (4 x 7,000) + 7,500 + (2 x 3,500) = Rs 42,500 a month, x 12 = Rs 5,10,000 (assumes Production is one flat charge) | [Vendor](https://www.ginesys.in/pricing) / M |
| Petpooja | Rs 10,000 per outlet; Rs 7,500 renewal | as listed | [Third party, snippet](https://techjockey.com/detail/petpooja-pos) / L |
| GoFrugal | "Might start at 500 rupees per month" | not calculated | [Vendor](https://cdn-origin.gofrugal.com/restaurant/bakery-software/sweet-shop-pos.html) / L |
| Unicommerce | Subscription price not found | none | [Vendor](https://unicommerce.com/) / L |

- TranZact conflict: third-party listings showed an Advanced plan at about Rs 16,948 a year and an official help page described two plans, one free and one Advanced — [TranZact help](https://help.letstranzact.com/support/solutions/articles/84000353355-what-are-the-plans-available-with-tranzact-). The new site's Rs 99,996 minimum is the current one I read, so the older figures look stale.

### Inferences
- Batch tracking is an upsell. At TranZact it starts at Rs 1,99,992 a year and at Zoho Inventory it is on Rs 27,588 a year (Premium). A low price for batch-level costing is a clear position for ZenZoo.

### Gaps
- Unicommerce, Katana paid and Marg current prices were not confirmed. Vyapar's own pricing page returned no plan data.

## Which combinations do none offer, and is factory-to-shop a real gap?

### Takeaway
"One system" alone is not a gap: Odoo, Ginesys, GoFrugal and Petpooja all document both sides. The gap, on limited evidence, is the affordable, non-food version that carries actual batch cost through to the counter sale.

### Cited Findings
- Odoo includes manufacturing and POS under "all apps" — [Odoo](https://www.odoo.com/pricing)
- Ginesys lists Production and POS modules on one price list — [Ginesys pricing](https://www.ginesys.in/pricing)
- GoFrugal and Petpooja document recipes, central kitchens and POS, but for food businesses — [GoFrugal](https://cdn-origin.gofrugal.com/restaurant/bakery-software/sweet-shop-pos.html), [Petpooja](https://www.petpooja.com/inventory)
- Vyapar pairs billing with a simple BOM at Rs 833/month, but its manufacturing page does not mention batch, wastage or job work — [Vyapar](https://vyaparapp.in/manufacturing)

### Inferences
Combinations I did not find documented by any of the 14 (limited search, medium-low confidence):
1. Actual batch cost feeding the POS so that a sale below true cost is flagged at the counter.
2. Issues versus BOM versus output by batch, with an "unaccounted material" figure in rupees.
3. A job-worker ledger joining material sent, shortage recovery, ITC-04 data, a one-year deadline warning and payment.
4. Piece counts by worker and batch, flowing into batch cost and wage payment.
5. A purchase-price rise automatically re-costing every BOM and listing products now below target margin.
6. GST at risk by supplier, joined to a hold on that supplier's payment.

Factory-to-shop is a real gap for the non-food small manufacturer who wants a single low-priced app. It is not a gap for food businesses, and larger firms can get it from Odoo or Ginesys at higher cost and with implementation work.

### Gaps
- All six combinations need hands-on vendor demos to confirm, especially at Tally (through TDL add-ons) and at ERPNext or Odoo (through customisation), which this search could not assess.

## Idea cards, ranked by likely payback

### Takeaway
Yield variance and true batch margin have the highest payback and share the same data, so they should be built together first. Owner quotes below are my own illustrative wording, not interview quotes. All rupee figures are [ESTIMATE] using the reference factory.

### Cited Findings

**Card 1. Asli Yield: BOM versus actual material**
- Problem (illustrative): "The bill says 100 kg should be enough. Every month I buy more, and nobody can tell me where it went."
- Rupee impact: unexplained loss assumed at 4% (from the [Patron worked example](https://www.patronaccounting.com/blog/bill-of-materials-vs-actual-issue), not a benchmark). Rs 1,80,00,000 x 4% = Rs 7,20,000 exposure. Recover 25-50%: **Rs 1,80,000 to Rs 3,60,000 a year**.
- AI or non-AI: **Non-AI** core. Optional AI photo capture of issue slips.
- Competitors: partial at ERPNext (process loss), Tally (manual), TranZact (AI image tracking). A rupee "unaccounted material" number was not found. Confidence medium-low.
- Data needed: BOM, material issues and returns, batch output, rejects, scrap sold.
- Pitch: See every kilo that went missing, in rupees, by batch.

**Card 2. True Batch Margin at the Counter**
- Problem (illustrative): "I think I make 20% on this. My bank balance says otherwise."
- Rupee impact: assume 20% of sales are underpriced and repricing recovers 4%. Rs 3,00,00,000 x 20% x 4% = **Rs 2,40,000 a year**. Low case 10% x 2% = Rs 60,000. High case 30% x 5% = Rs 4,50,000. Anchored loosely on the [Tally anecdotes](https://tallysolutions.com/smart-moves/expert-insights/whats-the-real-cost-of-your-product-a-behind-the-scenes-look-at-pricing-strategy/), which are not data.
- AI or non-AI: **Non-AI**.
- Competitors: profit per job at Tally; batch-to-POS margin not found. Confidence medium-low.
- Data needed: batch actual cost (Card 1), overhead allocation rule, POS sales by batch.
- Pitch: Know your real margin before you give the discount.

**Card 3. Material Price Shock Re-Cost**
- Problem (illustrative): "Steel went up last month, and I only changed my price after I'd already lost money."
- Rupee impact: on Rs 1,00,00,000 of key material, an 8% rise. A 45-day lag costs 1,00,00,000 x 8% x 45/365 = Rs 98,630. A 15-day lag costs Rs 32,877. Saving **Rs 65,753 per shock**. Optional forward buy of one month's stock: 8,33,333 x 8% = Rs 66,667, less carry 8,33,333 x 15% x 30/365 = Rs 10,274, net Rs 56,393. If prices fall 8% instead, the loss is Rs 76,941 (66,667 + 10,274).
- AI or non-AI: **Non-AI** re-cost. **AI** for any price forecast, which should be labelled uncertain.
- Competitors: ERPNext auto cost update; price feeds separate. Combination not found. Confidence medium.
- Data needed: purchase bills, BOMs, selling prices; external feed optional. [Context](https://knnindia.co.in/news/newsdetails/economy/steel-rubber-chemical-prices-surge-amid-west-asia-conflict-hit-manufacturing-clusters).
- Pitch: When a raw material price moves, see which products stopped making money that day.

**Card 4. Power Per Unit**
- Problem (illustrative): "The light bill goes up and I don't know which machine or which order did it."
- Rupee impact: 5% saving (assumption; [BEE](https://udit.beeindia.gov.in/?p=9295) shows programme savings but not this rate). Rs 12,00,000 x 5% = **Rs 60,000 a year**. Cost using [Qube price as reference](https://qube.eco/pricing): 3 x 5,950 + 3 x 75 x 12 = Rs 20,550 first year. Payback 20,550 / 60,000 x 12 = about 4 months.
- AI or non-AI: **Non-AI**. AI optional later for anomaly alerts.
- Competitors: not found in the 14; dedicated IoT vendors exist. Confidence low.
- Data needed: section meter or shift-end meter reading, batch output, tariff.
- Pitch: Put electricity on every batch, without buying a factory IoT system.

**Card 5. Job Worker Ledger with ITC-04 Clock**
- Problem (illustrative): "My material is lying with the job worker. He says it came back short. And my CA asks for ITC-04 at the last minute."
- Rupee impact: Rs 40,00,000 sent a year (assumed). Overdue 3% = Rs 1,20,000, GST 18% = Rs 21,600, interest 18% for a year = Rs 3,888; subtotal Rs 25,488, treating the tax as unrecoverable. Shortage 1.5% = Rs 60,000, half recovered = Rs 30,000. Total **about Rs 55,488 a year**. Avoided penalty up to [Rs 25,000](https://www.oxyzo.in/resources/blogs/itc-04-filing-process-benefit-exemption-and-penalties) not counted.
- AI or non-AI: **Non-AI**.
- Competitors: job work common; the joined ledger with deadline warning not found. Confidence medium-low.
- Data needed: challans, job worker GSTIN, HSN, quantities and dates, process loss norm, job rates.
- Pitch: Every kilo with every job worker, and a warning before GST makes it a sale.

**Card 6. GST at Risk by Supplier, with Payment Hold**
- Problem (illustrative): "I paid him in full, and he never filed. Now the credit is stuck."
- Rupee impact: ITC base Rs 1,80,00,000 x 18% = Rs 32,40,000 (assumes all purchases taxed at 18%). At 1% lost: **Rs 32,400**. At 3%: Rs 97,200. The 3% end comes from an unverified vendor claim, see Gaps.
- AI or non-AI: **Non-AI**.
- Competitors: matching exists at [Tally and Zoho](https://www.aiaccountant.com/blog/gstr-2b-reconciliation-tools-overview-663ca) and [BUSY](https://busy.in/gstr-reconciliation/). Supplier payment hold not found. Confidence medium-low.
- Data needed: GSTR-2B, purchase bills, supplier ledger (ZenZoo already has the ledger).
- Pitch: Don't pay the supplier who is costing you your GST credit.

**Card 7. Piece-Rate Linked to Batch**
- Problem (illustrative): "I pay for pieces. Later I find the rejects were paid too."
- Rupee impact: Rs 15,00,000 piece wages (half of labour, assumed). Overpaid 3% = Rs 45,000, two thirds recovered = **Rs 30,000 a year**. The main benefit is accurate labour cost per batch.
- AI or non-AI: **Non-AI**.
- Competitors: [PagarBook closest in payroll](https://blog.petpooja.com/industry-business-guides/payroll-software-textile-garment-shops-india/); batch link not found. Confidence medium-low.
- Data needed: worker, operation, pieces, rejects, rate, batch; PF and wage-code treatment.
- Pitch: Pay for good pieces, and see the labour inside every batch.

**Card 8. Factory-to-Shop Dead Stock Actions**
- Problem (illustrative): "The godown is full and the shop is short. I find out at year-end."
- Rupee impact: Rs 30,00,000 finished stock (assumed), 15% dead = Rs 4,50,000. Half cleared at 20% off = Rs 1,80,000 cash released; one-time discount Rs 45,000; interest saved at 15% = **Rs 27,000 a year**. The benefit is mostly cash released, not profit.
- AI or non-AI: **Non-AI** rules first. AI optional for suggesting which shop or dealer to push stock to.
- Competitors: GoFrugal has expiry reports and billing block. General action not found, but this column had no dedicated search. Confidence low.
- Data needed: batch stock by location, last sale date, shop sell-through, cost.
- Pitch: Stop making what isn't selling, and move what is stuck.

### Inferences
- Cards 1 and 2 share the same data and should be one module. Card 1's estimated Rs 1,80,000 to Rs 3,60,000 alone is 0.9x to 1.8x the Rs 1,99,992 a year that TranZact charges for its batch tier, which suggests room for a price well below that.
- These modules assume workers will actually record issues and output. That compliance risk is untested here and is the main reason any of these estimates could fall short.

### Gaps
- The vendor claim of 3-5% ITC leakage appeared only in a search summary; the page I fetched did not contain it, and I found no independent source.
- All rupee cards rest on assumptions, with no field data from Indian manufacturers. Real pilot numbers from 3-5 factories should replace them.
- Search cap reached (16 of 16). Not researched: Inc42 and YourStory founder interviews, TranZact founder commentary, DC-MSME scheme evaluations, dedicated checks on dealer ordering, dead stock and profit-by-product, and POS modules of Tally, ERPNext, Zoho and Marg.
