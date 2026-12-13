# How Indian POS / retail ERP / restaurant platforms serve multi-outlet and chain owners (state as of November 2026)

**Evidence tags used throughout.** `[V]` vendor page opened and read. `[V-x]` vendor page seen only as a search-result extract, not opened. `[3P]` third-party listing or reseller. `[COMP]` marketing by a competing vendor. `[USER]` user review, seen only as an extract. `[LAW-2]` secondary legal commentary, not the statute. `[STALE?]` dated before 2025, or undated with signs of age.

**What "verified" means here.** No product was tested hands-on and no vendor was contacted. Almost every capability below is a vendor claim. The closest thing to independent evidence is user reviews and regulatory forms. Prices were read on 9 November 2026 and most pricing pages carry no date of their own.

**Corrections to the brief.** Rista is operated by DotPe, so they are one row ([SourceForge](https://sourceforge.net/software/product/Rista/), [3P]). Petpooja's owner app is the Merchant App. "Captain Ordering App" appears on its pricing page as an add-on alongside KDS and kiosk ([Petpooja pricing](https://www.petpooja.com/poss/pricing), [V]), so it looks like a waiter order-taking tool rather than an owner app (inference from the name and its placement).

## Per-vendor comparison: pricing and multi-outlet capability

### Takeaway
I could confirm usable INR rates from the vendor's own page for only five products: Ginesys, Marg's H.O. module, Zoho Inventory, myBillBook and Tally. Petpooja publishes figures without saying what period or unit they cover, and the chain-focused vendors (Restroworks, UrbanPiper, Rista/DotPe, GoFrugal Enterprise) are quote-only.

### Cited Findings

| Vendor | Fit | Owner / HQ surface | Central control | Franchise / royalty | Offline | Price seen (ex GST unless noted) | Sources |
|---|---|---|---|---|---|---|---|
| **Petpooja** | Restaurants, 100,000+ claimed | Dashboard with zones; Merchant App | HO menu push with tracking, local overrides claimed | Owner sets franchise-owner access; royalty not mentioned | Billing offline except POS Lite; Local build to 50 outlets | Base ₹12,000; Ops Manager ₹20,000 / ₹30,000; Marketing ₹10,000-30,000. **Period and unit not stated.** 3P: $50/$95/$135 per location/month; older 3P: ₹10,000 year 1 then ₹7,500/yr per outlet | [V](https://www.petpooja.com/poss/pricing), [V](https://blog.petpooja.com/growth-scaling/petpooja-pos-features-that-simplify-large-chain-management/), [G2](https://www.g2.com/products/petpooja-poss/pricing), [SaaSWorthy](https://www.saasworthy.com/product/petpooja) |
| **Restroworks** (ex-Posist) | Enterprise restaurant chains | Cockpit app, Restaurant Analytics App | Company-level menus, price and tax, regional rollout; approval workflows, audit trails | Outlet P&L "to make royalty calculations easier"; older page says royalty templates | "Offline mode at the till", no detail | No figures; pricing "on a call". Capterra shows an unexplained US$200 start | [V](https://www.restroworks.com/restaurant-franchise-management-software/), [Capterra](https://www.capterra.in/reviews/142877/restroworks) |
| **UrbanPiper** | Aggregator middleware plus Prime POS | Not established | Central menu, publish logs, error report; brand-level menus | Not established | Not established | Quote. 3P: Prime POS from ₹8,850 for a two-year plan | [V](https://help.urbanpiper.com/ordering-channels/swiggy/manage-and-publish-your-menu), [Techjockey](https://techjockey.com/detail/prime-pos) |
| **Rista / DotPe** | Restaurants, cloud kitchens | Single dashboard (3P) | Central menu control, multi-brand invoices (3P) | Not established | Not established | No public price. 3P conflict inside one page: $111 vs $139 per licence per store | [SoftwareSuggest](https://www.softwaresuggest.com/rista-pos), [G2](https://www.g2.com/products/dotpe/pricing) |
| **GoFrugal** | Retail, restaurant, distribution, pharmacy | HQ dashboard; WhatsNow app | Push prices, combos, discounts; outlet-specific tax and pricing | Central masters; accounting central or by franchisee; royalty not mentioned | Bills locally, syncs on reconnect | Per store plus per extra user, licence or yearly subscription, Enterprise by quote. **All amounts blank (page under maintenance).** | [V](https://www.gofrugal.com/pricing.html), [V](https://www.gofrugal.com/multi-store-pos/billing-software.html), [V](https://www.gofrugal.com/retail/franchise-management-software.html) |
| **Marg ERP** | Pharmacy, distribution, retail | H.O. module, consolidated reports | Consolidated masters plus store-level price, offers, accounts | Not established | Not established | 10,000 (Starter) or 15,000 (Standard) per branch per year, no currency symbol shown. Unclear if base ERP licences are extra | [V](https://webxpert.margcompusoft.com/Home/Pricing) |
| **Ginesys** | Apparel and large-format retail | InsightX add-on; POS "central HQ visibility" | Not detailed on the pricing page | Franchise distribution with buyer-wise pricing, credit controls, dispatch planning | Not established | ERP user ₹7,000/mo (min 2); POS user ₹3,500/mo (min 2); Web/mPOS ₹4,000/mo (min 4); extra company ₹5,000/mo; GST returns ₹2,000/mo per GSTIN. Annual commitment. Implementation separate, no figure | [V](https://ginesys.in/pricing), [V-x](https://www.ginesys.in/vasyerp-vs-ginesys) |
| **Logic ERP** | Retail | No evidence found | No evidence found | No evidence found | No evidence found | No evidence found | See Gaps |
| **Zoho Inventory** | SMB multi-warehouse | Web and app | Transfer orders | None seen | Cloud-only per a competitor | Free; ₹999 / ₹2,299 / ₹4,999 / ₹7,499 per org per month with 1 / 2 / 4 / 6 / 10 locations; extra locations ₹600 | [V](https://www.zoho.com/in/inventory/pricing/), [Commmerce](https://commmerce.com/compare/commmerce-vs-zoho-inventory/) [COMP] |
| **Zoho POS** | SMB retail | Reports across branches | Single item repository; store-level pricing not stated | None seen | Offline billing with later sync | Not retrieved (pricing URLs returned 404) | [V](https://www.zoho.com/en-in/pos/features) |
| **Vyapar** | Micro and small shops | Not established | Not established | None seen | Not established | About ₹3,399/yr desktop; multi-user is a paid add-on | [Accountune](https://accountune.com/vyapar-vs-accountune-vs-mybillbook) [COMP] |
| **myBillBook** | Micro and small shops | App, web, desktop | None seen | None seen | Not stated | ₹3,490/yr Plus, ₹3,990/yr Pro, from ₹570/mo Pro Max (billed annually). Businesses: 1 / 1 / 2. Page FAQ says ₹349/mo, inconsistent | [V](https://mybillbook.in/pricing-plans) |
| **TallyPrime** | Accounting backbone | None seen | None seen | None seen | Local install; TSS gives "online data sync and consolidation" | Silver ₹22,500, Gold ₹67,500 one-time; TSS ₹4,500 / ₹13,500 per year; rental ₹8,100 / ₹24,300 per year (13 Jul 2026). Server about ₹2,70,000 (reseller only) | [V](https://tallysolutions.com/business-guides/tallyprime-total-cost-of-ownership-india/), [Mark IT](https://markitsolutions-website.pages.dev/pricing) [3P] |

- A reseller's Zoho Inventory list (Basic ₹840, Standard ₹1,680, Professional ₹2,800) conflicts with Zoho's current page and uses old plan names — [PrecisionTech](https://precisiontech.in/software/zoho/zoho-inventory/) [3P, STALE?].
- A third-party listing says Ginesys requires a minimum of 3 ERP users, whereas Ginesys's own page says 2 — [Ginesys](https://ginesys.in/pricing) [V].
- GoFrugal says its Starter, Standard and Professional editions "are best suited for businesses with less than five billing counters" — [GoFrugal pricing](https://www.gofrugal.com/pricing.html) [V].
- Indicative stack cost for restaurant chains: about ₹15-30K per month at 5 outlets and ₹40-60K at 10, not tied to one tool — [Restaurant Daily](https://restaurantdaily.vercel.app/blog/restaurant-chain-operations-software-comparison) [COMP, published by Mindweave Technologies, which sells a rival product].
- Restroworks is described as "enterprise tier", priced well above Petpooja for small chains — same [COMP] source. G2 reviewers rate it more expensive than Petpooja but better at meeting requirements and at support — [G2 compare](https://www.g2.com/compare/petpooja-vs-restroworks-cloud-kitchen-management) [USER aggregate].

### Inferences
Worked examples use published figures and my own assumptions, so treat them as order-of-magnitude.
- **Ginesys, 10 stores:** 10 POS users at ₹3,500 plus 2 ERP users at ₹7,000 is ₹49,000 per month, or ₹5,88,000 per year (₹58,800 per store), before implementation and GST-filing add-ons. This assumes one POS user per store.
- **Marg, 10 branches on Standard:** ₹1,50,000 per year, if base licences are not extra.
- **Tally, 10 sites:** using the reseller's sample of Server plus Gold per site, ₹9,45,000 up front and ₹1,35,000 per year in TSS from year two. Tally brings no POS, so a chain would pay for one on top (background knowledge).
- **Zoho Inventory, 25 locations:** ₹7,499 plus 15 × ₹600 is ₹16,499 per month if the add-on is per location. Its 15,000-orders cap would equal about 20 orders per store per day, too low for retail billing if POS bills count as orders (unconfirmed).
- GoFrugal's "less than five billing counters" line suggests chains get pushed to the quote-only Enterprise edition.
- Vyapar and myBillBook are not chain products. myBillBook's top plan includes 2 businesses and they sit at about one-tenth of the per-store cost of chain tools.

### Gaps
- **Logic ERP:** my one combined search returned nothing on it, and a dedicated search could not run because the session's web-search budget ran out. No claim can be made.
- **Vyapar:** its pricing page returned no content, and the multi-firm/GSTIN terms are unknown.
- **Petpooja:** the single most important unknown is whether ₹12,000 is per outlet per year. G2's USD figures imply a much higher number.
- **Rista:** ristaapps.com returned no readable content, so all Rista capability is third-party.
- **Zoho POS and GoFrugal** prices could not be read.

## Owner / HQ console and mobile owner app: what can be done versus view-only

### Takeaway
Every chain-grade vendor has a web console and a mobile app, but the store descriptions are about monitoring. Actions from the phone are claimed clearly only by GoFrugal (approvals) and vaguely by Petpooja.

### Cited Findings
- **Petpooja Merchant App, store listing:** lets merchants check statistics, sales and revenue for outlets in real time and get critical alerts; no editing actions listed. App Store 4.7 from 107 ratings, version 2.1.0 on 17 Oct 2025 — [App Store](https://apps.apple.com/us/app/id1362012013) [V].
- **Petpooja's blog goes further:** the owner can track the business and "make regulations and customisations through the app". The dashboard groups outlets into zones and shows a zone or the whole chain. Updated 13 Mar 2026 — [Petpooja blog](https://blog.petpooja.com/growth-scaling/petpooja-pos-features-that-simplify-large-chain-management/) [V]. This is in tension with the store listing.
- **Google Play:** about 4.5 stars from roughly 26,700 reviews, undated snapshot — [Play listing](https://play.google.com/store/apps/details?id=com.petpooja.billing&hl=en_IN) [USER, extract only].
- **Restroworks:** Cockpit app puts "the same numbers on mobile for regional and brand leadership"; Restaurant Analytics App says "Track every outlet on the go" — [Restroworks](https://www.restroworks.com/restaurant-franchise-management-software/) [V]. Both describe viewing.
- **GoFrugal WhatsNow:** outlet-wise sales, instant anomaly alerts, approving discount or request workflows, live reports — [GoFrugal multi-store](https://www.gofrugal.com/multi-store-pos/) [V-x]. Pricing page gives two conflicting free periods ("free for 1st year" and "Free for first month on purchase of monthly license") — [GoFrugal pricing](https://www.gofrugal.com/pricing.html) [V].
- An old GoFrugal FAQ says WhatsNow was limited to one licence per store and to Android at the time — [GoFrugal blog](https://www.gofrugal.com/blog/retail-app/) [V-x, STALE? about 900 days old].
- **Marg H.O. module:** view and analyse reports across branches, maintain consolidated masters — [Marg](https://webxpert.margcompusoft.com/Home/Pricing) [V]. No mobile owner app evidence found.
- **Zoho POS:** reports across all branches — [Zoho POS](https://www.zoho.com/en-in/pos/features) [V].

### Inferences
- Owner apps are largely read-only dashboards in how they are described. An owner app that acts (approve a price change, block an outlet, push a menu) would be differentiated, subject to the gap below.

### Gaps
- I did not get a feature-level list of owner-app actions for any vendor. Confirming view-only status needs a demo or the apps themselves.
- Restroworks HQ console details beyond the franchise page were not read.

## Central menu / catalogue control and aggregator sync

### Takeaway
Central push with outlet-level overrides is table stakes in vendor claims. Differences lie in governance (Restroworks claims approvals and audit trails) and in aggregator reliability, where UrbanPiper's own docs show a menu push can queue for hours.

### Cited Findings
- **Restroworks:** "Configure your menus, pricing, taxes, and charges at the company level, and roll out changes across regions". Outlets can price for "location-specific demand, with support for state tax setup". "Run independent menus for delivery app, website, kiosk, and aggregator storefront". "Set location-level permissions" and "approval workflows and complete audit trails". Outlets can pause a channel or 86 an item — [Restroworks](https://www.restroworks.com/restaurant-franchise-management-software/) [V].
- **Petpooja:** head-office push to selected outlets with a tracking screen and step log — [Petpooja features](https://blog.petpooja.com/operations-workflows/must-try-features-petpooja-pos/) [V-x]. Local price overrides — [Petpooja menu guide](https://blog.petpooja.com/industry-business-guides/restaurant-menu-management-software-guide/) [V-x]. Its large-chain article stresses standardising prices and does not mention overrides or edit locks — [Petpooja blog](https://blog.petpooja.com/growth-scaling/petpooja-pos-features-that-simplify-large-chain-management/) [V].
- **GoFrugal:** push prices, combos and discounts from one dashboard — [GoFrugal](https://www.gofrugal.com/multi-store-pos/) [V-x]. Outlet-specific tax, price structures and discount rules — [GoFrugal billing](https://www.gofrugal.com/multi-store-pos/billing-software.html) [V]. Store restriction is role-based access, with no explicit edit block — [GoFrugal franchise](https://www.gofrugal.com/retail/franchise-management-software.html) [V].
- **Marg:** Item Management and Scheme Management (rates and schemes across branches) are only on the Standard plan — [Marg](https://webxpert.margcompusoft.com/Home/Pricing) [V].
- **Zoho POS:** a single item repository with real-time inventory sync; price lists are by customer set, and store-level pricing is not stated — [Zoho POS](https://www.zoho.com/en-in/pos/features) [V].
- **UrbanPiper:** menus are managed centrally and published to Swiggy, with Publish Logs and an Error Report. For "Target server error" the cause is "Menu push is queued up due to multiple pushes or server lag at Swiggy" and the advice is "Wait for up to 4 hours" before publishing again. Swiggy accepts item prices only from ₹1 to ₹10,000 — [UrbanPiper help](https://help.urbanpiper.com/ordering-channels/swiggy/manage-and-publish-your-menu) [V]. The 4-hour figure applies to an error case and is not normal latency.
- **UrbanPiper Prime POS:** tailor item names, descriptions, prices and images per brand, and switch items or menus on or off per brand — [UrbanPiper](https://www.urbanpiper.com/restaurant-types-cloud-kitchen) [V-x].
- Aggregators treat each outlet as a separate business, so configuration for one outlet cannot be replicated to others of the same brand — [HUB overview on Scribd](https://www.scribd.com/document/618979208/HUB-Overview) [3P, STALE?].
- One G2 reviewer reports easy Swiggy/Zomato menu updates with "negligible" sync failures on Petpooja — [G2](https://www.g2.com/products/petpooja/reviews) [USER].

### Inferences
- The aggregator is the bottleneck vendors cannot fully control. A console that shows per-outlet, per-channel push status and handles queued retries would address a documented failure mode.

### Gaps
- No official UrbanPiper page found on outlet-level price overrides for aggregators.
- No vendor-independent data on typical aggregator menu-sync latency.

## Outlet types, franchise models and royalty billing

### Takeaway
None of the pages I read use COCO, FOFO or FOCO as a software concept. Franchise support is mostly access control plus reporting, and royalty invoicing as a built-in workflow is not evidenced on current pages.

### Cited Findings
- **Restroworks:** COCO/FOFO are not mentioned. Royalty appears only as "Real-time outlet-level P&L for accurate sales and performance data to make royalty calculations easier". Central Kitchen is a listed product, "Bulk production and supply" — [Restroworks](https://www.restroworks.com/restaurant-franchise-management-software/) [V].
- An older Posist page reportedly offered royalty templates per franchise outlet — [Posist](https://www.posist.com/?p=10280) [V-x, now redirects to the page above]. A partner page lists "franchise royalty tracking" — [AM World](https://amworldgroup.com/apps/pos-retail/posist-restroworks) [3P]. Whether templates still exist is unconfirmed.
- **Petpooja:** the owner "can regulate the amount of access that is to be provided to the outlet/ franchise owner". Central kitchen links to all outlets, with procurement, consumption tracking and delivery route planning. Royalty is not mentioned — [Petpooja blog](https://blog.petpooja.com/growth-scaling/petpooja-pos-features-that-simplify-large-chain-management/) [V]. Central kitchen also raises per-outlet low-stock alerts and consolidates routes from outlet purchase orders — [Petpooja large chain](https://www.petpooja.com/poss/large-chain-restaurant-pos-software) [V-x].
- **GoFrugal franchise page:** master data changes at HO sync to outlets, franchise-specific price rules, accounting "centrally or the franchisee can do the accounting and GST filing individually". Royalty and COCO/FOFO are not mentioned — [GoFrugal franchise](https://www.gofrugal.com/retail/franchise-management-software.html) [V].
- **Ginesys:** franchise distribution with buyer-wise pricing, credit controls and dispatch planning — [Ginesys](https://www.ginesys.in/vasyerp-vs-ginesys) [V-x, vendor-written comparison]. Consignment and franchise management are also cited by a listing — [FitGap](https://us.fitgap.com/products/ginesys-erp) [3P].
- **Rista:** suited to several brands sharing one kitchen and one stock room; Premium tier includes multi-brand management — [SoftwareSuggest](https://www.softwaresuggest.com/rista-pos) [3P].
- Typical Indian royalty of 4-8% of gross sales — [Restaurant Daily tool](https://restaurantdaily.vercel.app/tools/franchise-fee) [COMP, not a survey].

### Inferences
- Franchise economics (royalty accrual, invoice to franchisee, GST on royalty, minimum guarantee) appear to live in spreadsheets outside the POS for most chains. This is inferred from absence on vendor pages and needs customer interviews.
- Modelling ownership type as a first-class outlet attribute, driving permissions, invoicing and transfer documents, is not visibly done by anyone reviewed.

### Gaps
- No evidence on dark kitchen treatment beyond Rista's multi-brand listing and UrbanPiper's cloud-kitchen page.
- No source shows how any vendor raises a royalty invoice or books GST on it.
- Warehouses as an outlet type are documented only in Zoho (mapped to branches) and GoFrugal's pharmacy page.

## Adding a new outlet: self-serve or sales-led, time and cost

### Takeaway
Only Zoho and the micro-SMB tools are clearly self-serve. Chain vendors rely on sales calls and paid implementation, and I found no independent rollout times.

### Cited Findings
- **GoFrugal:** "Add new stores in minutes" — [GoFrugal billing](https://www.gofrugal.com/multi-store-pos/billing-software.html) [V, marketing]. Licences are per store and Enterprise is by quote; included service hours run from 30 minutes (Cash register) to 120 minutes (Professional), with 4, 6 and 9 hours listed on yearly plans — [GoFrugal pricing](https://www.gofrugal.com/pricing.html) [V].
- **Restroworks:** "pre-configured outlet templates, menu cloning, and tax templates"; pricing depends on group size, products, setup, integrations and rollout, discussed on a call — [Restroworks](https://www.restroworks.com/restaurant-franchise-management-software/) [V]. Implementation takes "weeks" — [Restaurant Daily](https://restaurantdaily.vercel.app/blog/restaurant-chain-operations-software-comparison) [COMP].
- **Petpooja:** Base includes online installation and training; Operations Manager includes 1 or 2 visits — [Petpooja pricing](https://www.petpooja.com/poss/pricing) [V]. On the Local build, Petpooja's team handles connections during setup, and it needs a dedicated Bridge Server PC — [Petpooja Local](https://blog.petpooja.com/industry-business-guides/run-multiple-outlets-one-pos-local-system/) [V, 9 Jul 2026].
- **Ginesys:** implementation is a separate one-time fee with no amount published; integrations cost extra; annual commitment — [Ginesys](https://ginesys.in/pricing) [V].
- **Zoho Inventory:** extra locations are a listed ₹600 add-on — [Zoho](https://www.zoho.com/in/inventory/pricing/) [V].
- Custom POS-to-accounting integrations run ₹50,000-2,00,000 per year — [Restaurant Daily](https://restaurantdaily.vercel.app/blog/restaurant-chain-operations-software-comparison) [COMP].

### Inferences
- No chain-grade vendor I reviewed lets an owner add an outlet and see the price without talking to someone. That is an inference from pricing pages, as self-serve flows may exist inside logged-in products.

### Gaps
- No independent time-to-live figures, per-outlet implementation fees, or hardware costs for any vendor.
- Whether discounts apply at volume is unknown; only a generic procurement guide suggests multi-unit brands have leverage ([Monetizely](https://www.getmonetizely.com/articles/procurement-guide-how-restaurant-amp-hospitality-pos-platforms-are-priced-for-multi-unit-brands), [3P]).

## India-specific multi-store complexity: GSTIN, transfers, FSSAI, drug licences

### Takeaway
The law makes outlet-level identity essential (GSTIN, FSSAI, drug licence attach to registrations and premises), yet vendor pages mostly stop at "GST compliant". Zoho POS makes the most specific GSTIN claim on transfers, and its sibling Books product shows the e-way bill gap.

### Cited Findings
**GST and stock transfers**
- Branches under different GSTINs are distinct persons under Section 25, and transfers between them are supplies even without consideration under Schedule I. Valuation falls under Rule 28 — [H N A & Co, Dec 2019](https://hnallp.com/a/valuation-for-interbranch-transactions-under-gst) [LAW-2, STALE? on date, though the provisions are still the framework used in 2026 commentary].
- Where the recipient has full input tax credit, invoice value is deemed open market value under Rule 28's second proviso. Rulings conflict on whether this can be chosen independently of the 90% proviso: *Specsmakers* (TN AAR) versus *GKB Lenses* (AAAR) — same source. Advance rulings bind only the parties.
- Taxable inter-branch supplies use a tax invoice; same-GSTIN warehouse moves generally use a delivery challan. E-way bill generally applies above ₹50,000, subject to state rules, and same-business movement does not by itself remove it — [GimBooks, 21 Oct 2026](https://www.gimbooks.com/blog/e-way-bill-multi-branch-workflow/) [3P, no statutory citations, and GimBooks sells billing software].
- Intra-state: delivery challan with e-way bill against it, only in states that require it. Inter-state: IGST invoice with e-way bill against it — [GSTZen, Feb 2021](https://gstzen.in/e-way-bill/e-way-bill-generation-for-various-scenarios.html) [LAW-2, STALE?].

**How vendors handle it**
- Zoho POS: "Transfer items between different locations along with GST rates", recorded intrastate and interstate "with the same and multiple GST identification numbers". E-way bills are not mentioned — [Zoho POS](https://www.zoho.com/en-in/pos/features) [V].
- Zoho Inventory lists e-way bill and transfer orders without plan-level detail — [Zoho](https://www.zoho.com/in/inventory/pricing/) [V].
- Zoho Books users say they must manually create a Delivery Challan to get an e-way bill for a stock transfer, and have requested generation from the transfer module — [Zoho community](https://help.zoho.com/portal/en/community/topic/e-way-bill-generation-and-custom-button-requirement-in-stock-transfer-module-in-zoho-books-india?page=2) [USER, extract]. This is confirmed only for Books.
- GoFrugal's page covers state-varying tax settings, e-invoicing and GSTR/TDS/TCS filing, but does not mention multiple GSTINs, transfer documents or e-way bills — [GoFrugal billing](https://www.gofrugal.com/multi-store-pos/billing-software.html) [V].
- Ginesys prices GST services per GSTIN: returns ₹2,000/mo up to 1,000 invoices, e-docs ₹2,000/mo up to 500 — [Ginesys](https://ginesys.in/pricing) [V]. The extra unit cost scales directly with state count.
- Petpooja gates E-Invoice: not in Operations Growth, 1,000 credits in Scale — [Petpooja pricing](https://www.petpooja.com/poss/pricing) [V].
- Restroworks offers state tax setup per location — [Restroworks](https://www.restroworks.com/restaurant-franchise-management-software/) [V].

**FSSAI**
- Each premises needs its own registration or licence; a licence is tied to its address. A head office not handling food needs none. A central kitchen supplying other states needs a Central licence. Franchisees generally hold the outlet licence. Transported products need labels with batch, dates and kitchen licence number. Late renewal costs ₹100 per day — [Velco Legal](https://velcolegalindia.com/blog/fssai-license-restaurant-chain-multiple-outlets) [LAW-2, private consultancy, no statutory citations].
- Sources conflict on whether a Central licence can cover several premises of one entity, and on whether the Central turnover threshold is ₹20 crore or ₹50 crore from 1 April 2026 — [TaxAJ](https://www.taxaj.com/learn/fssai-registration/), [Tax2Win](https://tax2win.in/guide/fssai-state-license-vs-central-license) [LAW-2; the search extract did not isolate which page holds which position]. Confirm against FoSCoS.

**Drug licences**
- Form 20 and Form 21 are retail licences for stated premises — [Form 20](https://www.meghealth.gov.in/forms/Form_20_Retail_Licence.pdf), [Form 21](https://meghealth.gov.in/forms/Form_21_Retail_Licence.pdf). Delhi's process checks premises area of at least 10 sq m — [Delhi Drugs Control](https://drugs.delhi.gov.in/sites/default/files/inline-files/1_grant_of_retail_licence.pdf).
- GoFrugal's pharmacy chain page covers batch tracking, expiry, warehouse-to-outlet and inter-outlet transfers and central purchase by min-max. It does not mention per-store drug licences or Schedule H registers, and does not say transfers are batch-tracked — [GoFrugal pharmacy](https://www.gofrugal.com/retail/chain-management/pharmacy/) [V].
- Marg maintains and verifies drug licences for suppliers and customers, with near-expiry alerts — [SaaSRat](https://saasrat.com/products/marg-pharmaceutical-erp) [3P]. That covers counterparties, not the chain's own stores.
- Vyapar prints the drug licence number on invoices and tracks batch and expiry — [Vyapar](https://api1.vyaparapp.in/free/billing-software-for-retail-shop/pharmacy) [V-x]. No multi-store evidence.
- RetailGraph is rated by comparison sites as strong on multi-store with central dashboard and inter-store transfer, and one comparison calls Marg's multi-store support "basic", contradicting Marg's marketing — [Codingclave](https://codingclave.com/blog/best-pharmacy-software-india-2026), [Accountune](https://accountune.com/best-billing-software-medical-store-india) [3P; extract did not isolate which].

### Inferences
- The ideal transfer flow needs the system to choose the document from the two outlets' GSTINs: same GSTIN gives a challan, different GSTIN gives a tax invoice valued under Rule 28, and an e-way bill is triggered on value and state rules. GST registration being state-wise makes this unavoidable for any cross-state chain (background knowledge, not sourced above).
- A per-premises compliance register (GSTIN, FSSAI, drug licence, expiry, printed on that store's bills) was not found on any vendor page. Per-store drug licensing is implied by premises-based forms rather than stated in text I read.

### Gaps
- Official text not retrieved: Drugs Rules on branch licensing, FSSAI's own rule on printing licence numbers on invoices, CGST Rule 138. The search budget ran out before these were closed.
- No vendor document found on FSSAI number per outlet on bills.
- TallyPrime Server's handling of multiple GSTINs is unconfirmed.

## Connectivity reality: offline behaviour and how central changes reach outlets

### Takeaway
Offline billing with later sync is a common claim, but I found no vendor that documents what happens to a central price or menu change when an outlet is offline, or how conflicts resolve.

### Cited Findings
- **Petpooja:** billing continues without internet and syncs on return, except POS Lite — [Petpooja features](https://blog.petpooja.com/operations-workflows/must-try-features-petpooja-pos/) [V-x]. Inventory works offline — [Petpooja inventory](https://www.petpooja.com/poss/restaurant-inventory-management-software) [V-x].
- **Petpooja Local:** up to 50 outlets on one on-site system; outlets at separate sites link to the same Bridge Server, "the on-site machine that holds your database". The article does not cover HO push or offline outlets — [Petpooja Local](https://blog.petpooja.com/industry-business-guides/run-multiple-outlets-one-pos-local-system/) [V, 9 Jul 2026].
- **Restroworks:** "keep the service running even during connectivity loss with an offline mode", no sync detail — [Restroworks](https://www.restroworks.com/restaurant-franchise-management-software/) [V].
- **GoFrugal:** bills stored locally and inventory updates cached until the link returns — [GoFrugal blog](https://www.gofrugal.com/blog/retail/billing-software/essential-features.html) [V-x]. Transactions, inventory and payments sync on reconnect — [GoFrugal billing](https://www.gofrugal.com/multi-store-pos/billing-software.html) [V].
- **Zoho POS:** offline billing with sync on restore — [Zoho POS](https://www.zoho.com/en-in/pos/features) [V].
- **Tally:** Gold covers unlimited concurrent users on a local network; TSS includes "online data sync and consolidation" — [Tally](https://tallysolutions.com/business-guides/tallyprime-total-cost-of-ownership-india/) [V, 13 Jul 2026]. Gold is LAN-based, so true multi-branch use typically needs Server — [ERP Research](https://www.erpresearch.com/pricing/tallyprime) [3P].
- **myBillBook:** auto-sync across unlimited devices; offline not stated on the pricing page — [myBillBook](https://mybillbook.in/pricing-plans) [V].

### Inferences
- A Petpooja-style Bridge Server shows real demand for local-first operation, and also a cost: a single on-site database for up to 50 outlets is a central point of failure that outlets across a bad WAN depend on (my reasoning, not reported).
- Publishing change-versioning and per-outlet "applied at" timestamps would be a credible differentiator, since nobody documents this.

### Gaps
- No field data on sync delays. No documentation of conflict resolution or stock drift during offline periods. Offline behaviour for Ginesys, Marg, UrbanPiper Prime and Rista was not established.

## What Indian chain owners complain about

### Takeaway
The evidence I could reach points to support follow-through, inventory depth, and contract or exit friction, but it is thin. Reddit and YouTube are unrepresented and the review sites were seen only as extracts.

### Cited Findings
- **Petpooja, Play Store (paraphrased from a search extract, verbatim text could not be retrieved):** one owner said features work well but was disappointed with the team and planned to leave when opening new branches. Others describe support contacts as hard to reach or unhelpful after payment, and appointments missed or rescheduled without notice — [Play listing](https://play.google.com/store/apps/details?id=com.petpooja.billing&hl=en_IN) [USER]. These are self-selected, undated reviews.
- **Petpooja, G2 and Capterra:** support is also often praised ("you will get immediate support even at night"); recurring weak spots are the inventory module and "a little higher pricing"; one Capterra reviewer at 3.0 said support can be improved — [G2](https://www.g2.com/products/petpooja/reviews), [Capterra](https://www.capterra.com/p/172163/Petpooja-Restaurant-Management-Platform/reviews/) [USER, extracts].
- **Petpooja, SpotSaaS:** complexity of features and limited integrations, from 29 reviews — [SpotSaaS](https://www.spotsaas.com/product/petpooja/reviews?page=2) [3P].
- **Restroworks, Capterra:** mixed, with some praise for prompt support and others citing lack of local support and long waits to connect — [Capterra](https://www.capterra.com/p/142877/Restroworks/reviews/?page=18) [USER, extract].
- **GoFrugal, Capterra:** "most schemes are useless for HQ customers having central pricing and offer management" — [Capterra](https://www.capterra.com/p/71693/GoFrugal-POS-Software/reviews/) [USER, extract, date unknown]. This is the only owner complaint I found aimed directly at HQ functions.
- **Lock-in:** Petpooja and Posist both use annual contracts, so leaving after three months still costs the remaining nine — [Restrofi](https://restrofi.com/blog/restaurant-pos-alternatives-india) or [Restaurant Daily](https://www.restaurantdaily.ai/blog/restaurant-daily-vs-petpooja-comparison) [COMP; extract did not isolate which].
- **Data exit:** Petpooja's own guide tells buyers to check they can export bills, item masters and customer data, and says past bills usually do not carry over in a switch — [Petpooja blog](https://blog.petpooja.com/industry-business-guides/best-restaurant-pos-software-india/) [V-x].
- **Reporting:** P&L consolidation needs Excel export, no native multi-outlet payroll, and reporting depth depends on add-ons — [Restaurant Daily](https://restaurantdaily.vercel.app/blog/restaurant-chain-operations-software-comparison) [COMP, unconfirmed].
- **VasyERP:** one very negative SourceForge review exists, details not read — [SourceForge](https://www.sourceforge.net/software/product/VasyERP) [USER].

### Inferences
- Support quality looks bimodal: fast for live billing faults and poor for follow-up on visits and account issues. That reading rests on small, self-selected samples.
- A complaint specifically about leaving "when opening new branches" suggests expansion is a natural switching moment and worth targeting.

### Gaps
- **Reddit:** the search tool refuses reddit.com, so no r/IndianStartups or r/Entrepreneur threads were read.
- **YouTube comments, NRAI and RAI publications:** not reached.
- **G2 and Capterra:** review pages returned 403, so only search extracts are available and no date or role could be checked.
- **Quantified sync-delay or bug complaints:** none found.

## Any 2025-2026 Indian entrant gaining traction with chains

### Takeaway
I found no 2025-2026 entrant with documented traction among chains. The largest capital event was incumbent Petpooja's Series C, and the newer names found are low-priced SMB challengers known mainly through their own marketing.

### Cited Findings
- Petpooja raised ₹137 crore led by Dharana Capital for AI, product and support; outlets date it variously to Sep 2025 and Jan 2026. Coverage cites 100,000+ restaurants across India, UAE and South Africa and over 7 million orders daily — [Inc42](https://inc42.com/?p=533255), [Restaurant India](https://www.restaurantindia.in/news/restaurant-india-news-petpooja-raises-rs-137-crore-to-boost-ai-and-product-expansion-in) [press; figures are company-sourced; extract did not isolate which outlet gave which].
- DineOpen, from ₹899 per month in India, publishes direct comparisons with Rista and DotPe dated October 2026 — [DineOpen](https://www.dineopen.com/vs/dineopen-vs-rista) [COMP, self-reported].
- Commmerce markets multi-store retail at "Rs.15/month" — [Commmerce](https://commmerce.com/multi-store-retail/) [COMP]. Restaurant Daily says it has no cross-outlet roll-up and does no billing — [Restaurant Daily](https://restaurantdaily.vercel.app/blog/restaurant-chain-operations-software-comparison).
- VasyERP claims 17,000+ brands in retail and grocery, starting about ₹11,999-₹12,999 — [Capterra](https://www.capterra.in/software/160846/vasyerp), [SourceForge](https://www.sourceforge.net/software/product/VasyERP) [3P]. A listing says it was acquired by Reliance Industries. **Verify this before using it**; it rests on one listing extract and would be strategically significant if true.
- QueueBuster raised about $8.16M Series A — [Techloy](https://www.techloy.com/indian-fintech-startup-queuebuster-raises-around-8-million/) [press, undated, STALE?]. Capterra shows 4.0 from 2 reviews — [Capterra](https://www.capterra.in/software/202430/queuebuster) [3P].

### Inferences
- The chain-owner console space looks contested by incumbents, with new entrants attacking on price at the single-outlet end. The middle (5-50 outlets, hybrid formats) looks less directly targeted, but the absence of evidence here is weak given search limits.

### Gaps
- No Entrackr or Inc42 2026 article on a new chain-focused POS was found.
- An Outlook Business piece on an NRAI-backed fintech surfaced in search and was not read, so it remains an open lead ([Outlook Business](https://www.outlookbusiness.com/feature/with-nrais-blessing-this-fintech-start-up-is-dreaming-big-should-restaurant-aggregators-be-worried-5964)).

## Gaps ZenZoo could exploit

### Takeaway
The strongest openings are price transparency, compliance tied to each outlet's legal identity, and provable delivery of central changes. All rest on what vendors publish, so each should be tested in competitor demos before it drives the roadmap.

### Cited Findings
The evidence for each gap is cited in the sections above and linked again in the list below.

### Inferences
1. **Published per-outlet price, with add-an-outlet in the console.** Restroworks prices on a call ([source](https://www.restroworks.com/restaurant-franchise-management-software/)), GoFrugal Enterprise is by quote ([source](https://www.gofrugal.com/pricing.html)), and Petpooja does not state a unit, while third parties range from ₹7,500 per year to $135 per month ([G2](https://www.g2.com/products/petpooja-poss/pricing), [SaaSWorthy](https://www.saasworthy.com/product/petpooja)). Confidence: high that the gap exists on public pages.
2. **Stock transfer that picks the legal document itself.** Same GSTIN gives a challan, different GSTIN gives a tax invoice with Rule 28 value, plus e-way bill ([GimBooks](https://www.gimbooks.com/blog/e-way-bill-multi-branch-workflow/), [H N A](https://hnallp.com/a/valuation-for-interbranch-transactions-under-gst)). Zoho Books users make challans by hand ([thread](https://help.zoho.com/portal/en/community/topic/e-way-bill-generation-and-custom-button-requirement-in-stock-transfer-module-in-zoho-books-india?page=2)), and GoFrugal's multi-store page is silent on it ([source](https://www.gofrugal.com/multi-store-pos/billing-software.html)). Confidence: medium, as vendor pages may undersell this.
3. **Provable central push.** Per-outlet, per-channel status, an offline queue, and "applied at" timestamps. UrbanPiper's docs say to wait up to 4 hours on a queued push ([source](https://help.urbanpiper.com/ordering-channels/swiggy/manage-and-publish-your-menu)). Petpooja claims tracking ([source](https://blog.petpooja.com/operations-workflows/must-try-features-petpooja-pos/)), so match it and go further on offline outlets, which no one documents. Confidence: medium.
4. **Per-premises compliance register.** FSSAI, drug licence and GSTIN per outlet, with expiry alerts and correct printing on bills. FSSAI attaches to each premises, with ₹100 per day late fees cited ([Velco](https://velcolegalindia.com/blog/fssai-license-restaurant-chain-multiple-outlets)). GoFrugal's pharmacy chain page omits licences and Schedule H ([source](https://www.gofrugal.com/retail/chain-management/pharmacy/)), and Marg's alerts cover suppliers and customers ([SaaSRat](https://saasrat.com/products/marg-pharmaceutical-erp)). Confidence: medium.
5. **Ownership type as a real outlet attribute, with royalty billing built in.** COCO/FOFO and royalty invoicing are absent from Restroworks' current page ([source](https://www.restroworks.com/restaurant-franchise-management-software/)), Petpooja's chain article ([source](https://blog.petpooja.com/growth-scaling/petpooja-pos-features-that-simplify-large-chain-management/)) and GoFrugal's franchise page ([source](https://www.gofrugal.com/retail/franchise-management-software.html)). Caveat: older Posist material mentions royalty templates ([source](https://www.posist.com/?p=10280)). Confidence: medium.
6. **An owner app that acts.** Store copy for Petpooja's app ([source](https://apps.apple.com/us/app/id1362012013)) and Restroworks' Cockpit ([source](https://www.restroworks.com/restaurant-franchise-management-software/)) describes viewing. GoFrugal's approvals ([source](https://www.gofrugal.com/multi-store-pos/)) are the bar to beat. Confidence: medium-low until the apps are tried.
7. **Exit and contract terms as a sales weapon.** Self-serve full export including past bills, and no annual lock-in. Petpooja's own guide says past bills usually do not carry over ([source](https://blog.petpooja.com/industry-business-guides/best-restaurant-pos-software-india/)), and competitors report annual contracts ([Restrofi](https://restrofi.com/blog/restaurant-pos-alternatives-india)). Confidence: medium-low, because the contract claim comes from a competitor.
8. **Win at the expansion moment, with follow-through on support.** A Play Store owner reported planning to leave Petpooja when opening new branches, and others report missed visits ([listing](https://play.google.com/store/apps/details?id=com.petpooja.billing&hl=en_IN)). Confidence: low, small self-selected sample.

Weaker than it looks: **hybrid retail plus F&B.** GoFrugal already sells retail and restaurant editions on one price list ([source](https://www.gofrugal.com/pricing.html)), and Petpooja has a retail invoice app ([Play](https://play.google.com/store/apps/details?id=com.petpooja.retail_invoice&hl=en_IN)). The claim to test is depth of the combined experience in one store, not whether anyone covers both.

### Gaps
- Each item above needs validation through competitor demos or trials and 10-15 chain-owner interviews. None has been tested against the live products.
