# Employee Performance, Labour and Loss-Prevention Analytics for Multi-Store Retail and F&B

State of evidence as of 9 November 2026.

Reading notes for the report writer:
- **Independent** means peer-reviewed or academic. **Vendor** means published by the seller or its partner. **Secondary** means press, law-firm, trade or blog commentary.
- **(listing)** means I saw only the search-result summary and did not open the page, usually because it blocked fetching. Treat these as leads to confirm before quoting.
- The search budget ran out before the last round, so several planned checks did not happen. They are listed under Gaps and were not filled from memory.
- Almost all evidence on monitoring and leaderboards comes from the US and Europe. The one Indian field experiment retrieved is Breza et al. on pay inequality.

## 1. Which staff, cashier and manager metrics are used, and which are proven, vanity or gameable?

### Takeaway
POS-based theft monitoring has the strongest independent evidence, and most of its measured value came from more selling rather than recovered cash. I found no independent evidence validating individual sales per labour hour, attach rate or no-sale counts as drivers of store results, and speed is documented to trade off against selling.

### Cited Findings
- Independent: Pierce, Snow and McAfee studied NCR Restaurant Guard, which analyses POS data, across 392 restaurants in 39 states. Theft fell 22% and revenue rose about 7%, or $2,982 per restaurant per week — [Washington University](https://source.washu.edu/2013/09/it-monitoring-effective-in-deterring-restaurant-fraud/)
- Independent: the same study puts the identifiable theft reduction at about $24 per week. It attributes the gains mainly to behaviour change among existing workers, with servers moving effort into selling. The authors could not see whether misconduct moved elsewhere, such as into inventory shrink. Published in Management Science 61(10), 2015 — [EurekAlert](https://eurekalert.org/news-releases/612859) (listing; revenue is reported as $2,975 to $2,982 across coverage)
- Independent: Mas and Moretti found in a supermarket chain that a 10% rise in co-worker productivity goes with a 1.7% rise in a cashier's effort. Most of the gain came from low-productivity workers alongside high-productivity ones, and effort responded to co-workers who could see the worker — [AER abstract](https://econpapers.repec.org/RePEc:aea:aecrev:v:99:y:2009:i:1:p:112-45) (listing)
- Independent: Tan and Netessine used about 200,000 POS transactions from five restaurants and found an inverted U. Server sales effort rises with workload at the cost of slower service, then past saturation servers drop selling and focus on speed — [Penn repository](https://repository.upenn.edu/oid_papers/297); [strategy+business](https://strategy-business.com/article/re00207) (listing)
- Independent, conflicting detail: a companion paper on the same chain found the saturation point generally not reached, so where it sits is unsettled — [strategy+business](https://strategy-business.com/article/re00207) (listing)
- Independent: when rank feedback fell short, furniture salespeople shifted effort across brands, a direct example of metrics moving effort rather than raising it — [Barankay working paper](https://repository.upenn.edu/mgmt_papers/264) (listing)
- Independent: a 2013 study of restaurant servers linked empowerment attitude to average check size — [Emerald](https://www.emeraldinsight.com/insight/content/doi/10.1108/00251741311326563/full/html) (listing)
- Secondary: industry guidance warns that gross sales alone misleads and suggests comparing each server's average check with the store average — [Shamrock](https://www.shamrockfoodservice.com/?p=17916) (listing); [Restaurant365 server sales report](https://docs.restaurant365.com/docs/server-sales-analysis) (listing)
- Vendor: Envysion's standard exceptions are abnormal voids, refunds with no customer present, excessive refunds, manager overrides, small-dollar transactions, 100% discounts and promo-voids, item deletions and no-sale drawer opens. It says item deletions may indicate training gaps rather than theft — [Envysion, April 2026](https://envysion.com/envysion/why-restaurant-operators-need-exception-based-reporting/)
- Secondary: an ECR Retail Loss survey across 19 countries describes four data points retailers use to flag internal theft: voided items, refunds to the same card, manual discounts and staff discount use — [ECR podcast listing](https://shows.acast.com/sell-more-and-lose-less-with-ecr-retail-loss/episodes/exception-based-reporting-in-retail) (listing; the fourth item is my reading of a truncated "staff")

### Inferences

| Metric | What the evidence supports | Gaming risk | Verdict |
|---|---|---|---|
| Gross sales by person | Shift-driven; misleading per trade guidance | High | Vanity. Drop it |
| Sales per labour hour | No validation per person. Store productivity did move with scheduling (section 5) | High per person; depends on staffing | Store and daypart level only |
| Average bill value | Moves with workload and server behaviour | Medium | Keep, adjusted for mix and daypart |
| Upsell or attach rate | No independent evidence retrieved | High: pushed add-ons, split items | Short owner-picked list, low weight |
| Voids, discounts, refunds | Standard exception signals; POS-based monitoring worked in Pierce et al., though the exact signals were not confirmed | Medium: moves to a manager's code | Audit signals. Never ranked |
| No-sale drawer opens | Vendor-listed only | Low, but noisy (change-making) | Audit context only |
| Speed of service | Documented trade-off with selling | High: rushed service, early bumps | Only paired with a quality guard |

- The Pierce numbers imply revenue gains roughly 120 times the identifiable theft saved ($2,975 against $24 per week). The commercial case is behaviour and focus, not catching people.
- That study covered US restaurants with servers, where drink sales were the main theft channel. Transfer to Indian hourly cashiers is untested.

### Gaps
- No independent evidence found for attach-rate programmes or suggestive-selling effects in retail or QSR.
- No study found linking no-sale counts to confirmed theft.
- Full text of Pierce et al. could not be opened (404), so tip effects and firing effects are unconfirmed.

## 2. How do good systems normalize for shift, daypart, footfall and product mix?

### Takeaway
No vendor page I could retrieve discloses its normalization method. The best usable guidance comes from research design: compare against matched peers, compare people with their own baseline, and avoid multi-metric rankings.

### Cited Findings
- Independent: Delfgaauw et al. evaluated each of 189 Dutch retail stores against three comparable control stores over four weeks, a usable template for peer-matched comparison — [IZA](https://newsroom.iza.org/en/archive/research/relative-bonus-payment-schemes-do-not-increase-performance) (listing); [Erasmus repository](https://repub.eur.nl/pub/21864) (listing)
- Independent: Mas and Moretti show a cashier's output depends on who shares the shift, so one person's number is not independent of the roster — [AER abstract](https://econpapers.repec.org/RePEc:aea:aecrev:v:99:y:2009:i:1:p:112-45) (listing)
- Independent: Tan and Netessine show sales per server shift with table load, so staffing must be controlled when comparing — [Penn repository](https://repository.upenn.edu/oid_papers/297) (listing)
- Independent: a retail-chain field experiment found that showing rankings on both overall and separate tasks appeared to reduce performance, and that separate-task rankings had no detectable effect — [Journal of Accounting Research paper listing](https://academicnewsletter.sufe.edu.cn/info/412917) (listing)
- Independent: pay differences in Indian manufacturing cut output and attendance when co-workers could not easily see productivity differences, with no detectable effect when they could. A fair method must therefore be explainable to the staff it affects — [QJE abstract](https://econpapers.repec.org/RePEc:oup:qjecon:v:133:y:2018:i:2:p:611-663.) (listing)
- Vendor: Appriss describes modelling more than 3,000 variables of employee activity patterns — [Loss Prevention Magazine case study](https://losspreventionmedia.com/case-study-using-ai-to-detect-fraudulent-and-abusive-employees) (listing)

### Inferences
- POS data sees bills served, not people who walked out. Bill count is a serviceable proxy for demand but understates it when a store is short-staffed.
- The full recommended method is in section 9.

### Gaps
- Research on footfall, conversion and understaffing (for example Perdikaki, Kesavan and Swaminathan; Mani, Kesavan and Swaminathan) was not retrieved.
- Funnel plots and shrinkage for small-sample league tables (Spiegelhalter and others) were planned but not retrieved. The section 9 use of them rests on general statistical knowledge and should be confirmed.
- No vendor documentation of Agilence, Solink, Nory or Fourth normalization logic was found.

## 3. Exception-based reporting and loss prevention: tools, AI detection, documented results and false positives

### Takeaway
One independent study shows a real effect. The rest of the headline shrink numbers are vendor-reported, and I found no published false-positive rate from any vendor. Exception reporting also cannot see goods that were never rung up.

### Cited Findings

**Documented results**

| Result | Source type | Citation |
|---|---|---|
| Theft down 22%, revenue up about 7% across 392 restaurants | Independent | [WashU](https://source.washu.edu/2013/09/it-monitoring-effective-in-deterring-restaurant-fraud/) |
| Raley's: shrink down more than $18M in one year, credited largely to operational issues and fraud found with Agilence (2010) | Vendor | [Retail IT Insights, source: Agilence](https://www.retailitinsights.com/doc/raleys-reduces-shrink-by-over-18m-in-one-0001) |
| 10 to 50% shrink reduction listed as a customer benefit | Vendor partner | [Cisco and Agilence brief](https://cisco.com/c/dam/assets/sol/retail/Cisco_Agilence_PSP_030110.pdf) (listing) |
| 33x ROI and 38-day breakeven; the underlying study of 10 customers uses self-reported benefits | Vendor | [RFP Wiki](https://www.rfp.wiki/retail-ecommerce/retail-loss-prevention-software/agilence) (listing) |
| Denny's: unauthorized comps or discounts down 1.2% (unclear whether percent or points) | Vendor | [Envysion case study](https://envysion.com/media/Envysion_case-study_Dennys.pdf); [2021 case study](https://envysion.com/media/2021-Dennys-Case-Study.pdf) (listing) |
| Jack in the Box: lower refunds, voids and shrink, unquantified; labour down about 0.5 to 1% | Vendor | [Solink case study](https://www.casestudies.com/company/solink/case-study/jack-in-the-box-customer-case-study) (listing) |
| Regional department store: investigation time down 25%, based on four preliminary cases | Vendor | [Appriss](https://info.apprissretail.com/hubfs/Resource-Center/AR5012-Case-Study-Department-Store_Secure.pdf) (listing) |

**How the products work**
- Oracle Retail XBRi Cloud uses embedded analytics to surface anomalous behaviour, escalates exceptions to analysts automatically and integrates with Xstore (2018 release) — [Retail Insight Network](https://www.retail-insight-network.com/news/oracle-retail-xbri-updated-detect-fraudulent-activities/) (listing); [press release copy](https://multichannelmerchant.com/press-releases/oracle-empowers-retailers-detect-omnichannel-theft-embedded-science) (listing)
- Appriss's 2026 materials describe AI analytics across employees, locations, products and processes with natural-language search — [Appriss overview](https://info.apprissretail.com/hubfs/Appriss%20Secure%20Overview%202026.pdf) (listing)
- Envysion and Solink pair each flagged POS transaction with the matching video clip, and Envysion describes video review as how managers separate theft from honest error — [Envysion](https://envysion.com/envysion/why-restaurant-operators-need-exception-based-reporting/); [Solink](https://solink.com/resources/point-of-sale-employee-theft/) (listing)
- Indian computer-vision options exist. Wobot plugs into existing CCTV for SOP compliance, food safety and loss prevention, with a dated claim of 10,000+ installations — [IndiaAI](https://indiaai.gov.in/article/trusting-the-third-eye) (listing). BootLabs describes CCTV matched to POS data to flag items served but not billed, geography unconfirmed — [BootLabs](https://bootlabs-website.pages.dev/cs-qsr-underbilling) (listing)

**False positives and blind spots**
- Vendor only: Appriss says its AI reduces false positives, with no measured rate — [Appriss blog](https://apprissretail.com/blog/what-kinds-of-employee-fraud-does-ai-catch) (listing)
- Secondary: reviewers note that Appriss detection quality depends on the completeness of daily POS, tender and HR master data — [RFP Wiki](https://www.rfp.wiki/vendors/appriss-retail) (listing)
- Secondary: Walmart staff told Wired in 2020 that Everseen flagged innocent behaviour and missed real events, some calling it "NeverSeen"; Walmart denied false positives were widespread — [AI Incident Database](https://incidentdatabase.ai/reports/2131) (listing); [Fox Business](https://www.foxbusiness.com/technology/walmart-employee-complaints-ai) (listing). A later report says some staff see false alarms declining — [Let's Data Science](https://letsdatascience.com/news/walmart-uses-ai-cameras-for-store-operations-6aa4c505) (listing)
- Secondary: exception reporting cannot catch sweethearting when items are never scanned, because unscanned items never enter the data — [ASIS Security Management](https://www.asisonline.org/security-management-magazine/articles/2009/12/new-solutions-to-old-problems/) (listing)
- Secondary: one guide recommends monthly audits of thresholds and false positives — [FitGap](https://us.fitgap.com/stack-guides/stopping-shrink-at-the-register-with-real-time-exception-monitoring-and-coaching-loops) (listing)

**Scale**
- NRF put US shrink at 1.6% for FY2022, up from 1.4%, and over $112 billion — [CNBC](https://www.cnbc.com/2023/09/26/organized-retail-crime-and-theft-not-increasing-much-nrf-study-finds.html) (listing). Internal theft was 28.85% of shrink and external theft 36.15% — [InVue, citing NRF](https://invue.com/resource-center/blog/6-retail-shrinkage-statistics) (listing)
- NRF's newer report surveys 70 companies and focuses on external theft and violence, and I found no updated internal-theft share in it — [NRF](https://nrf.com/research/the-impact-of-retail-theft-violence-2025) (listing)
- ECR's illustrative model for a 100-store, €100M chain estimates €495,000 of staff theft against about €40,000 detected, a 92% "detection gap". This is a worked example, not a measurement — [ECR Retail Loss blog, July 2025](https://ecr-group.netlify.app/blog/leveraging-communication-strategies-to-reduce-staff-dishonesty) (the site appears to be a mirror of ECR's; confirm on the main site)
- Treat with caution: Envysion repeats claims that internal theft is about 75% of US inventory shortages and that some QSRs lose up to 7% of sales. These are third-party figures with no primary source — [Envysion](https://envysion.com/envysion/why-restaurant-operators-need-exception-based-reporting/)

### Inferences
- Base rates make naive alerts unsafe. As an illustration only, if 2% of staff are dishonest and a detector is 90% sensitive and 90% specific, about 84% of flagged people are innocent. A flag must be a question, not a finding.
- Because the same monitoring mostly worked by changing behaviour, ZenZoo gets much of the value by making controls visible and preventing abuse, with less reliance on detection.
- Stock variance is the required complement, since POS exceptions cannot see unrung goods.

### Gaps
- No vendor-published or independent false-positive rate was found for any product named.
- Nothing could be verified on Restaurant Magic or its relationship with Fourth. The search for it did not run.
- Nothing retrieved on Fourth's loss-prevention features, or on Nory having a loss-prevention module.
- Staff-side accounts of being wrongly flagged in POS monitoring were not found. The UK Post Office Horizon case is the obvious cautionary precedent for system-generated shortfalls, but that search did not run.
- ECR's primary research on exception reporting was not opened; only blog and event listings appeared.

## 4. Cash handling in cash-heavy markets: drawer variance, deposits, UPI QR swap, soundbox mismatch, cash-vs-UPI manipulation

### Takeaway
Employee QR substitution is a documented Indian fraud, with alleged amounts of around ₹50 lakh and above in single stores. Dynamic QR tied to the bill plus reconciliation against the payment provider's settlement narrows that channel but does not remove it, and a soundbox is not proof of payment.

### Cited Findings
- Secondary (police allegations in press): at a Kochi textile shop, staff allegedly had customers scan images of their personal QR codes — [Onmanorama, August 2025](https://www.onmanorama.com/kerala/top-news/2025/08/08/textile-shop-qr-code-fraud-palarivattom-shop.html) (listing)
- Secondary: at a Kerala jewellery store, former employees allegedly replaced the official QR with personal GPay codes, diverting over ₹60 lakh — [Onmanorama, June 2025](https://www.onmanorama.com/news/kerala/2025/06/11/over-60-lakh-diverted-diya-krishna-store.amp.html) (listing)
- Secondary: a Goa medical-store employee was booked over an alleged ₹49.68 lakh diversion by replacing the official QR with her own — [Herald Goa](https://www.heraldgoa.in/?p=468410) (listing). A similar Goa report cites about ₹50 lakh and may be the same case — [The Goan](https://www.thegoan.net/goa-news/%EF%BB%BFqr-code-swap-employee-diverts-%E2%82%B950l-payments/145175.html) (listing)
- Secondary: outsiders also paste their QR over shop codes — [Lokmat Times](https://www.lokmattimes.com/mumbai/mumbai-man-replaces-qr-codes-at-shops-diverts-customer-payments-to-his-account-arrested-a522) (listing); [Deccan Herald](https://www.deccanherald.com/india/madhya-pradesh/qr-code-scam-fraudsters-swap-scanners-overnight-with-fake-ones-in-mps-khajuraho-3352633) (listing)
- Secondary, low authority: customers use edited screenshots, recorded payment alerts and fake apps. Sources warn that a fake app shows success only on the customer's phone and that shops should confirm credit in their own account rather than rely on a sound alert — [ScamDekho](https://scamdekho.in/blog/fake-upi-payment-apps-india) (listing); [India TV](https://www.indiatvnews.com/amp/technology/news/fake-upi-apps-alert-scammers-using-lookalikes-of-phonepe-google-pay-to-cheat-users-2025-04-03-983800) (listing); [Moneylife](https://www.moneylife.in/article/fraud-alert-upi-is-fast-and-convenient-but-one-careless-tap-can-cost-you-dearly/81497.html) (listing)
- Vendor: a static QR is not linked to the POS bill — [Fynd](https://www.fynd.com/blog/upi-payment-integration-in-pos-complete-guide-for-retail-stores-selling-in-india) (listing). Static QR is rated moderate fraud risk because the amount is editable, against lower for an amount-locked dynamic code — [PayU](https://payu.in/blog/?p=15687) (listing)
- Vendor: above about 50 transactions a day, matching UPI to bills by hand takes one to two hours a night — [DineOpen](https://www.dineopen.com/blog/upi-digital-payments-restaurant-setup-guide.html) (listing). Razorpay pitches a dynamic soundbox with automated reconciliation when integrated with billing — [Razorpay](https://razorpay.com/blog/?p=15034) (listing)

### Inferences
- Expected digital payment with no matching settlement is the key signal. If a bill is marked UPI and the provider never settles it, the money went elsewhere. This catches the documented substitution pattern whenever a bill exists.
- If staff divert payment and also skip or void the bill, the signal moves to post-settlement voids and to stock variance.
- Cash-for-UPI manipulation (collecting cash while recording another tender, or moving tender after settlement) was not documented in anything retrieved, but ZenZoo can see tender changes directly. Log every tender edit and look at each cashier's cash share against peers in the same daypart.
- A blind count at shift end (the cashier counts without seeing the expected figure) and a per-shift handover assign variance to the right person. This is a recommendation; I retrieved no source on it.

### Gaps
- No RBI or NPCI guidance, and no data on the cash-versus-UPI share of Indian retail, was retrieved.
- No published drawer-variance tolerances or deposit-reconciliation standards were retrieved.
- A figure of ₹805 crore across 10.64 lakh UPI fraud incidents in the first eight months of FY26, attributed to a Lok Sabha answer, appeared in a blog. The primary was not confirmed, so do not use it without checking.
- No source documented soundbox mismatch as a staff fraud specifically.

## 5. Labour and shifts: scheduling, attendance, payroll and incentives

### Takeaway
Forecast-led scheduling has only vendor evidence for cost savings, while schedule stability has a randomized trial showing higher sales. Indian tools cover attendance and payroll well, but none retrieved connect POS performance to incentive calculation.

### Cited Findings
- Independent: a randomized trial at Gap across 28 stores (19 treatment, 9 control, November 2015 to August 2016) raised median sales 7% and labour productivity 5%, an estimated $2.9M in sales. Levers were tech-enabled shift swapping, core scheduling and a soft 20+ hour guarantee — [UChicago](https://news.uchicago.edu/story/stable-scheduling-increases-sales-and-employee-productivity-study-finds) (listing); [WorkLife Law report](https://worklifelaw.org/projects/stable-scheduling-study/report/) (listing). Lead researcher Lambert links the gains to better retention of experienced staff — [UChicago](https://news.uchicago.edu/story/stable-scheduling-increases-sales-and-employee-productivity-study-finds) (listing)
- Vendor: Nory claims most customers cut labour cost 10 to 25% in the first weeks — [Nory](https://nory.ai/workforce-management/) (listing); its pilots of the AI assistant reported 5 to 11% — [Nory blog](https://www.nory.ai/blog/ai-scheduling-assistant) (listing). Roasting Plant reports an 18% cut and forecasts within 2.8% — [Nory case study](https://nory.ai/case-study/roasting-plant-takes-control-of-labour-with-nory/) (listing). Rocksalt reports 7% — [case study](https://www.casestudies.com/company/nory/case-study/rocksalt-reduces-labour-costs-by-7-and-grows-business-with-nory) (listing)
- Vendor: 7shifts reports Fresh Restaurants at 12% in one year — [case study](https://www.casestudies.com/company/7shifts/case-study/how-fresh-restaurants-reduced-their-labor-cost-by-12-in-one-year-with-7shifts) (listing) and Main Squeeze at 25% over 9 months — [case study](https://www.casestudies.com/company/7shifts/case-study/how-main-squeeze-reduced-their-labor-by-25-across-10-locations-in-9-months) (listing)
- Secondary: Deputy is described as stronger on automatic scheduling and forecasting than Homebase — [Gusto](https://gusto.com/resources/guides/best-homebase-alternatives) (listing). G2 lists Harri as applicant tracking and onboarding, across 50,000+ locations — [G2](https://www.g2.com/compare/harri-harri-vs-homebase) (listing)
- Vendor documentation: greytHR offers a selfie checked against a stored photo, geofence sign-in, geofence plus selfie with manager review, and geofence auto sign-in — [greytHR marking methods](https://www.greythr.com/help-admin/attendance-management/attendance-marking-methods) (listing). Auto sign-in does not support selfie or face recognition — [greytHR help](https://www.greythr.com/greythr-help/admin/answers/123889805/) (listing)
- Secondary: PagarBook offers selfie or face attendance, GPS and flexi shifts, listed around ₹499 per staff per year, with no price on the vendor's own site — [Techjockey](https://www.techjockey.com/detail/pagarbook) (listing); [PagarBook](https://pagarbook.com/) (listing). SalaryBox lists selfie, GPS and QR check-in, unlimited geofences and scheduling, with an AI selfie tier, but prices conflict across listings — [FitGap](https://us.fitgap.com/products/salarybox) (listing); [Techjockey](https://www.techjockey.com/detail/salarybox) (listing)
- Vendor: Petpooja offers Attendo, formerly Petpooja Payroll, with admin and employee apps, punch-in, leave, and attendance integrated with payroll. Its own blog says advanced verification including strong geofencing is limited, and incentives are not mentioned — [Petpooja blog](https://blog.petpooja.com/people-payroll/mobile-attendance-apps-for-indian-smes/)
- Indian context: TeamLease-sourced reporting puts QSR monthly turnover at roughly 10 to 40% — [India Retailing](https://www.indiaretailing.com/2024/06/02/the-state-of-workforce-in-qsr-industry-report) (listing), and about 75% of QSR staff have under three years' tenure — [HRKatha](https://www.hrkatha.com/research/75-of-qsr-sector-workforce-serves-tenures-of-less-than-3-years-report/) (listing). BetterPlace reported 19% monthly attrition for retail and QSR frontline roles in FY22 — [Business Insider India](https://www.businessinsider.in/careers/news/hectic-jobs-in-retail-and-quick-service-restaurants-is-leading-to-high-attrition-report/articleshow/94250545.cms) (listing). About 64% of QSR workers receive no incentives — [Spiritz](https://spiritz.in/2024/04/29/large-number-of-qsrs-in-india-faltering-on-employee-welfare) (listing)

### Inferences
- The widely differing vendor labour-savings claims, from about 0.5 to 25%, depend on starting point and are not comparable. Solink's 0.5 to 1% is likely closer to what an already-disciplined chain would see.
- ZenZoo should treat predictable rosters as a sales lever and a fairness feature, not only as a cost tool.
- With turnover this high, any per-person trend needs a new-joiner mode. Long-window baselines will not exist for much of the workforce.

### Gaps
- Nothing retrieved on Fourth's scheduling, or on FieldAssist. The latter may be sales-force automation rather than store labour.
- Keka, Darwinbox and Zimyo feature details came only from a competitor's blog and review sites, so they are not reliable enough to cite.
- No retail frontline incentive or commission module was found in any Indian HR product.
- Homebase and Harri earned-wage or cash-out features could not be confirmed.

## 6. Motivation: leaderboards, incentives and the staff's own app

### Takeaway
Public or individual rank feedback has mixed-to-negative evidence in retail. Effects are best when the goal feels reachable, participation is willing and pay differences are understood. There is no independent evidence yet on "my earnings today" apps.

### Cited Findings
- Independent: in a three-year randomized trial with 1,754 furniture salespeople, removing private rank feedback raised sales about 11%, for men only. Adding benchmarks to rank recovered the loss. This remains a working paper — [Penn repository](https://repository.upenn.edu/bepp_papers/75) (listing); [Wharton profile](https://mgmt.wharton.upenn.edu/profile/1303) (listing)
- Independent: across 189 Dutch stores, relative pay with weekly feedback did not raise performance overall. Stores far behind did not respond, and stores close to winning did — [Erasmus](https://repub.eur.nl/pub/21864) (listing); [IZA](https://newsroom.iza.org/en/archive/research/relative-bonus-payment-schemes-do-not-increase-performance) (listing)
- Independent: Hammedi et al. (2021, Journal of Business Research) ran two large field experiments in retail and telemarketing and found gamified work hurt engagement and well-being, moderated by employees' willingness to take part — [UCLouvain](https://research.dial.uclouvain.be/handle/2078.5/120007)
- Secondary: coverage of that work reports store-versus-store and employee-versus-employee contests at a global sports retailer, lower performance among participants overall, and much rarer harm when staff could opt out — [strategy+business](https://digitaledition.strategy-business.com/article/Are+we+having+fun+%28at+work%29+yet%3F/4090930/718080/article.html) (listing; the page did not load on fetch)
- Independent: Indian manufacturing workers paid unequally for reasons they could not observe cut output by 0.45 standard deviations and attendance by 18 percentage points, with no detectable harm when productivity differences were clear — [QJE abstract](https://econpapers.repec.org/RePEc:oup:qjecon:v:133:y:2018:i:2:p:611-663.) (listing). An earlier working paper reported smaller averages of 0.24 SD and 12% — [NBER](https://www.nber.org/papers/w22491.pdf) (listing)
- Independent: in a retail chain field experiment, only 30.5% of employees opened their performance reports — [JAR paper listing](https://academicnewsletter.sufe.edu.cn/info/412917) (listing)
- Independent, provisional: input-based relative feedback raised performance most among low performers, in a conference paper — [AAA listing](https://convention2.allacademic.com/one/aaa/mas22/online_program_direct_link/view_paper/1896673/) (listing)
- Secondary: Amazon has run warehouse work games, and Amazon staff in India have reportedly competed in a cricket-themed delivery league. Critics note firms rarely share results and that gamification can be a way to hold down pay — [UniversityXP](https://www.universityxp.com/news/2023/2/20/why-gamifying-the-workplace-can-be-a-nightmare-for-workers) (listing); [ITPro](https://www.itpro.com/business-strategy/careers-training/367554/how-to-stop-gamification-from-becoming-a-horror-story) (listing)

### Inferences
- High performers are not the group that needs rank. Barankay suggests top-ranked staff may coast, while Mas and Moretti show strong workers lift others simply by being visible on shift. Rostering a strong worker with new staff may do more than a leaderboard.
- Default to team goals and benchmark bands. Show rank, if at all, only as an opt-in.
- Breza et al. argue for explaining every rupee of difference. This is the strongest argument for the staff app, since it makes the reason for pay differences visible.
- The 30.5% figure says dashboards staff must seek out will go unused, so push a short daily WhatsApp summary.

### Gaps
- No direct evidence on high-performer attrition under leaderboards.
- No independent evidence on real-time earnings visibility. Kaur, Kremer and Mullainathan's Indian work on pay timing and effort was planned but not retrieved.
- Team-versus-individual commission evidence (Chan, Li and Pierce, department-store sales teams) was not retrieved.
- No independent data found on Target, Walmart or Axonify programmes.
- Indian camera and biometric attendance trials (Duflo, Hanna and Ryan; Dhaliwal and Hanna) were not retrieved.

## 7. India legal and ethical constraints

### Takeaway
Attendance, payroll and loss-prevention processing have a reasonable consent-free footing under Section 7(i) from May 2027, but performance monitoring is actively contested, so the two should be designed as separate purposes. Biometrics, audio and any deduction from wages need the most caution. Everything here is commentary rather than settled law and needs counsel review.

### Cited Findings
- Section 7(i) permits processing "for the purposes of employment or those related to safeguarding the employer from loss or liability, such as prevention of corporate espionage, maintenance of confidentiality of trade secrets, intellectual property, classified information or provision of any service or benefit sought by a Data Principal who is an employee" — [Bar and Bench](https://www.barandbench.com/law-firms/view-point/navigating-legitimate-use-exemption-employee-data-digital-personal-data-protection-act-2023)
- The same article lists performance evaluation among employment functions, and flags as open whether 7(i) covers post-employment retention, contract staff, and conflict with employee rights to correct or erase — [Bar and Bench](https://www.barandbench.com/law-firms/view-point/navigating-legitimate-use-exemption-employee-data-digital-personal-data-protection-act-2023)
- Contrary view: a LiveLaw article (6 July 2026) argues productivity tracking and behavioural profiling fall outside 7(i), that contract clauses authorising them are void under Section 23 of the Contract Act, and that consent bundled into a job offer is not free — [LiveLaw](https://www.livelaw.in/articles/employment-surveillance-clauses-void-dpdp-regime-539957). Union commentary pushes the same narrow reading — [FES](https://collections.fes.de/publikationen/content/pagetext/1990055) (listing)
- King Stubb and Kasiva says the Act does not expressly impose a Puttaswamy-style proportionality test on private monitoring, but recommends documenting why less intrusive options were not enough, along with a monitoring policy covering purpose, access and retention. Location tracking should be limited to working hours and work roles. CCTV footage needs retention limits and restricted access — [KSK, updated 9 September 2026](https://ksandk.com/data-protection-and-data-privacy/can-employers-monitor-employees-dpdp-act/)
- Relying on 7(i) removes consent but not Section 8 duties such as purpose limitation and retention — [Mynd DPDP wiki](https://dpdp.myndsolution.com/wiki/guides/employee-data-hr-and-payroll/) (listing)
- Timeline: Rules notified 13 November 2025 (some sources say 14), consent-manager provisions from 13 November 2026, and main obligations plus penalties of up to ₹250 crore from 13 May 2027 — [KSK](https://ksandk.com/data-protection-and-data-privacy/can-employers-monitor-employees-dpdp-act/); [Mynd key dates](https://dpdp.myndsolution.com/wiki/guides/key-dates-and-commencement/index.md) (listing)
- MeitY has consulted on shortening the window to 12 months, and I found no notified amendment — [Storyboard18](https://www.storyboard18.com/digital/meity-seeks-industry-views-on-fast-tracking-dpdp-act-rollout-proposes-12-month-compliance-timeline-88332.htm) (listing); [Takshashila](https://takshashila.org.in/content/blogs/20260126-meity-considers-reducing-dpdpa-compliance-timelines.html) (listing). One law-firm piece says the 18-month date is May 13, 2026, which appears to be a typo for 2027 — [SS Rana](https://ssrana.in/articles/meity-plans-to-cut-short-dpdp-compliance-timeline-and-notify-cross-border-restrictions-for-sdfs/) (listing)
- Biometrics: commentary flags an unresolved overlap with the older SPDI written-consent rules — [Mondaq](https://www.mondaq.com/india/data-protection/1755320/is-consent-required-to-process-employees-personal-data-under-the-dpdp-act) (listing). A biometric vendor recommends explicit, separate consent and deletion on exit, which is a practice view rather than a statutory rule — [Mantra](https://blog.mantratec.com/DPDP-Biometrics-Compliance) (listing)
- Audio and calls: Indian practitioner guides treat audio as a bigger step than video, call metadata as easier to justify than content, and hidden recording as the main red flag. These are commentary and cite little primary law — [Studio Matrx](https://www.studiomatrx.org/guides/cctv-in-workplaces-india) (listing); [Callyzer](https://callyzer.co/blog/how-to-monitor-employee-call-logs-legally-in-india/) (listing); [Lawbhoomi](https://lawbhoomi.com/employee-privacy-vs-employer-monitoring-where-do-we-stand-from-a-legal-perspective) (listing)
- Labour codes: the Code on Wages took effect 21 November 2025 and Central Rules were notified 8 May 2026. Employers must give seven days to explain before fines or deductions for absence, damage or loss. Total deductions are capped at 50% of wages. Wage, attendance and deduction registers may be electronic and must be kept five years. Wage slips are required on or before pay day. State-specific rules may differ — [Legal500](https://www.legal500.com/intelligence/india/employment-and-hr/notified-code-on-wages-central-rules-2026-what-employers-need-to-know)
- Section 18 lists fines, absence, damage or loss and court-ordered amounts among permitted deductions — [Lawrbit](https://www.lawrbit.com/hr-and-labour/code-on-wages-2019-wages-payment-bonus-procedure/) (listing)

### Inferences
- Label loss-prevention and performance as separate purposes, with separate access and retention. If the narrow reading prevails, loss-prevention processing is the better-protected of the two, and team-level performance is the less exposed form of performance processing.
- Section 5 notice attaches to consent, so a 7(i) flow may not strictly require it. Give a plain-language notice anyway, since it costs little and supports fairness.
- For selfie or fingerprint attendance, take separate consent and always offer a real non-biometric alternative such as a PIN or QR, so that refusal is genuine.
- Automatic deduction of drawer shortages should not exist in the product. A variance can only start the seven-day explanation flow.
- Most shops and restaurants likely fall under state rather than central rules, so the Central Rules are a guide and state status needs checking per market.

### Gaps
- Official Gazette text of the Act, Rules and Section 18 could not be opened (blocked or unsearched), so section-level statements rely on commentary.
- A May 2026 law-firm paper on the limits of employee data processing was downloaded but could not be read in this environment, and is worth checking — [ELP](https://elplaw.in/wp-content/uploads/2026/05/Processing-employee-related-data-Where-are-the-potential-boundaries.pdf)
- Whether a cash shortage counts as a permitted "loss" deduction was not confirmed. My recollection is that the older Payment of Wages Act allowed deduction for loss of money the employee must account for, where directly attributable to neglect or default, and that the Code is similar. Verify before relying on it.
- Whether commissions and incentives count as "wages" under the Code was not confirmed, and it affects incentive design and PF calculations.
- No court or Data Protection Board ruling on workplace POS monitoring was found.

## 8. Customer-feedback links to staff

### Takeaway
Linking feedback to the bill is useful at shift and store level. Having staff solicit Google reviews that name them is now explicitly against Google's rules, and customer scores carry documented bias, so neither should drive individual pay.

### Cited Findings
- Google added Maps policy language reported on 17 April 2026 prohibiting "merchants requesting that staff solicit a certain number of reviews" and requesting reviews with specific content "including content that identifies a staff member". Asking for genuine reviews without incentive remains allowed — [PPC Land](https://ppc.land/google-tightens-maps-review-policy-staff-names-and-quotas-now-banned/)
- Incentives for reviews and selective solicitation of positive reviews are prohibited — [ApplauseHQ](https://www.applausehq.com/blog/googles-rules-for-incentivizing-reviews) (listing); [Birdeye guidance](https://support.birdeye.com/en/articles/15069023-google-review-request-policy-best-practices-for-staff-names-and-review-templates) (listing). Sentiment-based routing of who gets asked is treated as a violation — [Widewail](https://www.widewail.com/blog/google-just-doubled-down-on-review-integrity.-heres-your-playbook) (listing)
- Independent: Hekman et al. (Academy of Management Journal, 2010) found customer ratings vary with worker race and gender under identical service — [paper](https://leeds-faculty.colorado.edu/dahe7472/AMJ%20Best%20Paper%20Finalist%202011.pdf) (listing). In one experiment viewers rated a white male clerk 19% higher than the other two actors on the same script — [CustomerThink](https://customerthink.com/?p=75837) (listing)
- Vendor: Reelo combines the e-bill with loyalty and suggests a review request on the bill, claiming 3 to 5 times more reviews — [Reelo](https://reelo.io/blog/why-the-bill-is-the-most-wasted-touchpoint-in-your-restaurant/) (listing). Its feedback guide describes catching unhappy customers before they post publicly and nudging happy ones online, a pattern that risks the sentiment-routing rule — [Reelo](https://reelo.io/blog/restaurant-feedback-system-never-let-an-unhappy-customer-walk-out-the-door/) (listing)

### Inferences
- Send one identical feedback request on every e-bill, with the same Google link for everyone, and never ask the customer to name the staff member.
- Use bill-linked private scores for coaching at shift and store level, with minimum sample sizes.
- Caste, regional, language and gender bias in Indian customer ratings is a plausible parallel to the US finding, but it is unstudied in what I retrieved.

### Gaps
- No evidence retrieved on NPS by individual employee or on its gaming.
- Google's primary policy text was not opened; PPC Land quotes the clauses and notes that enforcement is largely pattern-based and that the scope is debated.

## 9. Recommended metric set, fair-comparison method and automation-first design

### Takeaway
Build a system that prevents abuse at the point of sale, measures teams for pay and coaching, keeps integrity signals in a private review queue, and shows each worker exactly what they earned and why. The combination of POS, payment settlement, stock, roster and incentive data in one product is what Indian tools do not currently appear to offer.

### Cited Findings
- Evidence supporting this design is cited in sections 1 to 8. The most load-bearing items are Pierce et al. on POS monitoring, Barankay and Delfgaauw et al. on ranks, Hammedi et al. on gamification, Breza et al. on explained pay, the Gap trial on rosters, the Legal500 summary on the seven-day explanation rule, and Google's April 2026 clauses.

### Inferences

**Recommended metric set (12). Each metric has one job: Pay, Coach or Audit.**

| # | Metric | Level | Use |
|---|---|---|---|
| 1 | Sales per labour hour against expected | Store and daypart | Pay (store pool), Coach |
| 2 | Labour cost against forecast roster, plus roster stability | Store | Manager Coach |
| 3 | Bill value index (actual against mix- and daypart-adjusted expected) | Person and team | Coach, optional Pay |
| 4 | Focus-item attach index (3 to 5 items chosen by owner) | Team | Coach, guarded by returns |
| 5 | Service speed index by peak band, only where timestamps exist | Station and team | Coach, paired with feedback |
| 6 | Attendance reliability, excluding employer-caused changes | Person | Pay gate, Coach |
| 7 | Post-sale reversals: voids after settlement, bill edits, refunds without original bill | Person and approver | Audit |
| 8 | Manual discount leakage outside configured offers, by approver | Person and approver | Audit |
| 9 | Cash variance per shift from blind count, plus no-sale opens | Person and shift | Audit |
| 10 | Digital settlement match: POS UPI and card against provider settlement, including tender edits | Store, then person | Audit |
| 11 | High-risk stock variance by counter and shift | Store and counter | Audit |
| 12 | Bill-linked private customer feedback, minimum sample applied | Shift and store | Coach |

Excluded on purpose: gross sales by person, public ranks, individual Google review counts, and any Audit metric in a leaderboard.

**Fair-comparison method** (my design; statistical components should be validated on ZenZoo data)
1. Compare like with like: same role and store first, then against 3 to 5 matched stores by format, city tier, size and age, following the matched-control logic used by Delfgaauw et al.
2. Express results as actual against expected. Expected values come from store, daypart, weekday, festival or local-event flags, channel (dine-in, delivery, retail), category mix and team size on shift. Start with simple mix and daypart standardization. Move to hierarchical models with store effects once a tenant has enough data.
3. Lead with each person's own trend over a rolling 4 to 8 weeks. New joiners get a 30-day onboarding view with no comparisons.
4. Show uncertainty. Suppress comparisons below a minimum number of bills or shifts, use shrinkage so small samples pull toward the store average, and use funnel plots for exception rates so only those beyond chance limits appear.
5. Fix attribution first. Detect shared logins, and credit bills by shift-team where one person rings and another serves. Treat store-wide stock, staffing or outage issues as excluded periods.
6. Report one composite band per person (for example Building, Steady, Strong), never multiple rankings, given the JAR finding on multi-rank feedback.

**Automation-first design that does not feel like surveillance**

- Prevention first:
  - Dynamic QR bound to each bill, with a UPI tender only confirmed by provider callback, never by a soundbox or a tap.
  - A registry and daily verification of any static QR codes.
  - Blind cash counts and shift handover.
  - Refunds to the original tender.
  - A mandatory reason code and second-person approval for post-settlement voids and high discounts.
- Three views with different audiences:
  - **My Day** for staff, delivered as a daily WhatsApp summary plus app: hours accrued, incentive accrued so far, the arithmetic behind it, personal trend, benchmark band and a dispute button.
  - **Our Store** for the team: progress against one shared goal, what is working, and no bottom list.
  - **Review Queue** for owners and area managers only: pattern-based cases with context, likely innocent explanations and the employee's response.
- Case flow: reason captured at the action, then repeat-pattern rule, then employee explanation, then owner decision, then an outcome label used to tune thresholds. Publish each rule's confirmed-case rate to owners so noisy rules get retired. Language is "needs a look", never "theft".
- Incentives: store pool first, split by hours worked, paid in rupees on an absolute formula from the first rupee rather than a rank prize. A small individual kicker can follow. Near-reachable tiers reflect the Delfgaauw finding on laggards and near-winners. Team integrity gates should apply to the store, not to an individual accused by an algorithm.
- Roster: forecast-led, with published shifts in advance, in-app swaps and a stable core team, on the Gap evidence. Pair strong staff with new joiners on shift, on the Mas and Moretti evidence.
- Hard limits:
  - No automatic pay deductions, dismissals or accusations.
  - No audio.
  - No location outside clock-in moments.
  - No biometric-only attendance.
  - No staff-named Google review prompts.
  - No public bottom lists.
  - Gamification only as opt-in.
- Compliance built in:
  - Separate purposes for loss-prevention and performance, with role-based access and retention limits.
  - A plain-language notice in the staff's language and a deletion schedule.
  - Exported wage slips, attendance and deduction registers.
  - A built-in seven-day explanation workflow before any deduction.
- Prove it per tenant: roll out in waves with control stores and report revenue, exceptions, attrition and attendance, since the literature shows such programmes can have null or negative effects.

**What would beat current Indian options**
- Attendance and payroll tools such as greytHR, PagarBook, SalaryBox and Petpooja's Attendo do not show POS-linked incentives in what I retrieved. Wobot sees video, with no POS integration found. Reelo sees feedback.
- ZenZoo can join POS exceptions, UPI settlement, stock variance, roster and incentive payout in one place, with the worker able to see their own earnings. This claim rests on limited search, and competitor roadmaps should be checked.
- The most India-specific differentiator is UPI settlement matching at cashier level, which targets the documented staff QR-substitution fraud.

**Suggested build order**
1. POS controls, settlement matching, blind counts and the review queue.
2. Attendance, roster, payroll export and My Day.
3. Store pool incentives and matched-store comparisons.
4. Predictive anomaly models and optional video linking, only after outcome labels exist.

### Gaps
- All thresholds, tiers and weights above are untested design proposals and need pilot data.
- No retrieved study tests this exact combination in India.
- Legal review is required before launch, especially on biometrics, incentives as wages, deductions and state-level rules.
