# AI applications with demonstrable money impact for Indian manufacturer-retailers and traders

State of evidence as of 9 November 2026. Sources older than 2024 are marked [STALE?].

**Evidence labels:** [Hard] = primary regulation, court record, official price page, or a controlled or independent benchmark. [Vendor] = claim by a company selling the thing. [Press] = secondary reporting. [Estimate] = my own arithmetic with stated assumptions.

**Method:** 16 of 16 allowed web searches were used, then the budget was stopped. Reddit, G2 and Capterra were not attempted. Several TRAI and Meta facts are carried over from the earlier note in this repo, `research_notes/Multi store owner console strategy/broadcast_tasks_calling.md`, and were not re-read here. Some non-India studies appear below. They are labelled and used only as method evidence (what works in principle), never as Indian market evidence.

**Exchange rate assumption for all rupee conversions:** ₹92 per US dollar, the rate implied by an [Edesy September 2026 conversion](https://edesy.in/blog/bolna-ai-pricing-alternatives-2026.md) noted in the earlier repo research. All vendor costs are before 18% GST and partner markup unless stated.

---

## AI collections: voice or WhatsApp agents chasing payments in Indian languages

### Takeaway
The plumbing is cheap (about ₹3.90 per connected minute) and legal if done carefully, but I found no controlled evidence of recovery uplift in India, and none at all for trade credit between small businesses. Build scheduled WhatsApp reminders first (a rule, about ₹0.12 each), add AI voice only for accounts that ignore them, and measure it with a built-in holdout group.

### Cited Findings

**Recovery results: all vendor-reported, none with a control group**
- QuickCapital Finance (Hyderabad NBFC, Telugu/Hindi/English): EMI default rate 9.2% to 5.4% at month 4, pickup 60% to 88%, ₹8 lakh a month of team cost redeployed. No control group, and reminders and caller ID changed at the same time. [Vendor] — [FawksAI case study](https://fawksai-new-landing-page.pages.dev/case-studies/ai-voice-agent-bfsi-nbfc-emi-collection-loan-default-reduction)
- Exotel's "leading financial institution": 50% pickup, 18-20% conversion, over 90% accuracy, and **a hallucination rate reported as "under 10%"**. No baseline, sample size or control. [Vendor] — [Exotel case study](https://exotel.com/case-study/leading-financial-institution-india/)
- Exotel says traditional collection methods succeed under 20% of the time. No method is given. [Vendor] — [Exotel blog](https://exotel.com/blog/ai-voice-agents-india-debt-collection-exotel/)
- Edesy's Hindi debt-collection page claims a 35% recovery increase and calls from ₹6 a minute, with no method. [Vendor] — [Edesy](https://edesy.in/ai-voice-agent/use-cases/debt-collection/in/hindi)
- Reverie claims over 1 million conversations a month at one-tenth the cost, with no baseline. [Vendor] — [Reverie](https://reverieinc.com/?p=1286280)
- Gnani.ai and Razorpay announced a voice payment collections platform in February 2026, and Gnani states over ten million calls daily in more than 38 languages. [Vendor/Press] — [The Paypers](https://thepaypers.com/payments/news/gnaniai-and-razorpay-launch-ai-voice-payment-collections-platform)
- DPDzero raised a $7 million Series A in February 2026 to serve debt collection, and says it has compliance measures built in. The article could not be opened for detail. [Press] — [YourStory](https://yourstory.com/2026/02/dpd-zero-ai-debt-collection-platform-raises-7-million-series-a)

**Cost per call**
- Sarvam voice agents cost ₹3.50 a minute pay-as-you-go, ₹3.00 on the Business plan, billed per 60-second pulse rounded up, covering platform, speech and voice models. Telephony is ₹0.20 per 30-second pulse. Only connected calls bill, and voicemail counts as connected. [Hard, vendor price page, via earlier repo note] — [Sarvam](https://docs.sarvam.ai/voice-agents/pricing)
- Bolna was reported at ₹7 a minute falling to ₹3 at volume in November 2025. [Press, via earlier repo note] — [YourStory](https://yourstory.com/2025/11/bengaluru-startup-bolna-ai-voice-infrastructure-enterprises-indian-languages)
- A WhatsApp utility message in India costs about ₹0.115 and marketing about ₹0.8631 before partner markup (July 2026 figures). [Press, via earlier repo note] — [eCorpIT](https://ecorpit.com/whatsapp-business-api-cost-india-d2c-2026/)

**TRAI and consent**
- TRAI's Third Amendment of 18 September 2026 defines an A2P call as one "initiated by an application, software system, or automated platform without direct human dialling", including "robo-calls and/or pre-recorded/artificial voice technologies". Every sender must declare A2P use and calling number ranges to the originating operator in advance. Undeclared calls are treated as unsolicited commercial communication. [Hard, via earlier repo note] — [TRAI Third Amendment](https://www.trai.gov.in/sites/default/files/2026-09/Regulation_18092026.pdf)
- TRAI refused to exclude AI-enabled calls or calls handed to humans, and said the regulations "apply to all A2P calls". [Hard, via earlier repo note] — [TRAI Third Amendment memorandum](https://www.trai.gov.in/sites/default/files/2026-09/Regulation_18092026.pdf)
- The A2P intimation takes effect 60 days after Gazette publication. If that was 18 September 2026, the date is about 17 November 2026, which is days away. The Gazette date is unconfirmed. [Hard with an unconfirmed date, via earlier repo note] — [TRAI Third Amendment](https://www.trai.gov.in/sites/default/files/2026-09/Regulation_18092026.pdf)
- The 1600 series is for service and transaction calls by RBI, SEBI, IRDAI and PFRDA regulated entities and government. The 140 series is for promotional calls and is subject to DND blocking. Neither fits a trader's payment reminder. [Hard] — [TRAI Press Release 91/2026](https://trai.gov.in/sites/default/files/2026-07/PR_No91of2026.pdf)
- "Commercial Communication" means a call whose primary purpose is "to inform about or advertise or solicit business for" goods, services or a supplier. A "Transactional Voice Call" is for "alerts to its own customers or account holders". [Hard, via earlier repo note] — [TCCCPR 2018](https://www.trai.gov.in/sites/default/files/2024-09/RegulationUcc19072018.pdf)
- Consent under TRAI's rules does not exempt a sender from the DPDP Act. [Hard, via earlier repo note] — [TRAI Third Amendment](https://www.trai.gov.in/sites/default/files/2026-09/Regulation_18092026.pdf)
- Action can begin after three unique complaints where AI detection also flags the number. [Press, via earlier repo note] — [PolicyEdge](https://www.policyedge.in/p/trai-finalises-new-spam-rules-covering-ai-detection-robocalls-and-consumer-appeals)
- WhatsApp utility templates must be non-promotional and specific to the user. Mixed content is automatically marketing. Misuse leads to rate limits and conversion of templates to marketing. [Hard, via earlier repo note] — [Meta template categorization](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-categorization)

**Conduct limits for non-regulated businesses**
- RBI rules bar lenders' agents from "intimidation or harassment of any kind, either verbal or physical". These bind regulated lenders, not traders. [Press/parliamentary, STALE? 2010 answer cited] — [Lok Sabha answer](https://eparlib.nic.in/bitstream/123456789/617798/1/119270.pdf)
- A lawyer's guide of August 2025 lists criminal intimidation, defamation, trespass and extortion (under old IPC numbering) as routes against abusive recovery. It gives 8 a.m. to 7 p.m. as the RBI calling window (2008 guidelines) and says involving neighbours or family is a breach. It covers bank and NBFC agents only. [Press, STALE? for the 2008 rule] — [Advocate Gandhi](https://advocategandhi.com/?p=17618)
- MSMED Act: buyers must pay within 45 days of acceptance, and late payment attracts compound interest at three times the RBI bank rate. [Press, law firm] — [KS&K](https://ksandk.com/insolvency/debt-recovery-under-msmed-act/)
- Disputes go to the Micro and Small Enterprises Facilitation Council and the Samadhaan portal, reserved for micro and small enterprises. [Press] — [KS&K](https://ksandk.com/md/insolvency/debt-recovery-under-msmed-act/); [LawSathi](https://lawsathi.in/recovery-of-dues-under-msme-samadhaan-scheme-a-guide-for-com/)
- I found no single statute governing a private business's calls to chase ordinary trade dues. [Negative finding from one search]

### Inferences
- **Per-call cost [Estimate]:** a 60-second connected call is one agent pulse ₹3.50 + two telephony pulses ₹0.40 = **₹3.90**. A 90-second call is two pulses ₹7.00 + three telephony pulses ₹0.60 = **₹7.60**. Short, single-purpose calls are materially cheaper because of the 60-second rounding.
- **The honest uplift number is unknown.** The product should prove it: split each owner's overdue accounts at random, half receiving rule-based WhatsApp reminders and half also receiving AI calls, and show the difference in rupees collected. This turns a weak claim into a number the owner has watched happen.
- **Legal design:** A payment reminder is arguably not "commercial communication" by content, but because TRAI applies the regime to all A2P calls, assume the declaration duty applies. Use a licensed Indian telephony provider, an ordinary declared business number, and get written confirmation of who files the A2P declaration. 1600 and 140 numbers are not the route.
- **Consent design:** capture consent at the credit sale ("may we remind you on WhatsApp and phone?") and store it with the customer record. Offer opt-out on every message. For B2B debtors, treat the phone number holder as an individual under DPDP unless counsel advises otherwise.
- **Conduct code to hard-wire into the agent, borrowing RBI's standard as a safe benchmark rather than as binding law:** say it is automated and who it is for; calls 9 a.m. to 7 p.m. (the overlap of the 8 a.m. to 7 p.m. RBI window above and the 9 a.m. to 9 p.m. promotional window [reported by a vendor](https://caller.digital/blog/trai-dlt-compliance-ai-outbound-calling-india-2026), via the earlier repo note); never mention the debt to anyone but the debtor; no threats, no mention of police or legal consequences beyond a factual statement approved by the owner; hand off to a human on dispute; cap attempts, for example three calls per overdue cycle.
- **A hallucination rate "under 10%" is disqualifying for a free-form money conversation.** Confine the agent to fixed facts from the ledger (amount, invoice, due date) and let it capture only four outcomes: paid, promise with date, dispute, wrong person.

### Gaps
- No independent or controlled recovery data in India, and no data for B2B trade credit at small-business scale.
- Whether retail and wholesale traders can use the MSMED delayed-payment route. KS&K does not say. Needs a legal check before ZenZoo promises it.
- Exact BNS sections are unverified. A search summary mapped these offences to BNS 351 and 356, but no opened page confirmed it and the statute was not read. The current RBI collection text and how the 2026 A2P declaration works for a multi-tenant platform are also unverified.

---

## AI selling: virtual try-on, generated model photos, product video, catalogues

### Takeaway
Image generation at ₹3-12 per image is the clearest "see the money" AI for apparel, because it replaces a real cost line. There is no independent evidence of sales uplift for Indian sellers. Sarees are harder than Western garments, and marketplaces are giving similar tools away, so the wedge is direct selling on WhatsApp and in-store, with human approval of fabric fidelity.

### Cited Findings

**Price per image or SKU**
- Gemini image list prices per image: `gemini-nano-banana-2.1` $0.0336 (1K), $0.0504 (2K), $0.113 (4K). `gemini-3.1-flash-lite-image` $0.0336 (1K). `gemini-3-pro-image` $0.134 (1K/2K). [Hard, official price page] — [Google AI pricing](https://aistudio.google.com/docs/pricing)
- `gemini-omni-1.2-flash` video is about $0.07 per second at 720p. [Hard] — [Google AI pricing](https://aistudio.google.com/docs/pricing)
- FASHN.ai is quoted at $0.075 per image, and PixelAPI markets try-on at ₹3 per image. The source is PixelAPI's own developer post, a competitor. [Vendor] — [DEV Community](https://dev.to/om_prakash_3311f8a4576605/i-built-a-virtual-try-on-api-for-indian-e-commerce-sellers-10x-cheaper-than-fashnai-3bog)
- Rewarx lists Fashn.ai at ₹6+ and Klingai at ₹8+ per image. [Vendor] — [Rewarx](https://www.rewarx.com/blogs/ai-fashion-photography-tools-pricing-comparison-full-breakdown-2026)
- Botika: Pro $46 a month billed annually with 600 credits a year; one photo is one credit and one video is five. That works out to about $0.92 per credit ($552 / 600). Advanced is listed at $40 and $100, unclearly labelled, with 1,000 credits a year. The page does not mention sarees. [Hard for price, my division] — [Botika pricing](https://botika.com/pricing)
- FlixStock publishes no prices, does not mention India on its page, and is listed with a Polish address. It claims 12x faster time-to-content. [Vendor] — [FlixStock](https://www.flixstock.com/)
- A saree-focused vendor says a physical shoot costs ₹1,200-2,500 per SKU after retouching. [Vendor] — [AI Saree Studio blog](https://drape-magic-ai.lovable.app/blog/ai-saree-photography-2026)

**Quality and sarees**
- Muapi says sarees, lehengas and similar garments present draping and layering challenges that generic try-on models handle poorly, and offers an ethnic-wear workflow. [Vendor] — [Muapi](https://muapi.ai/workflow/virtual-try-on-indian-ethnic-wear-nano-banana/playground)
- A Meesho-seller guide says AI images are not rejected for being AI, but unrealistic fabric distortion is. This is a vendor blog and not official policy. [Vendor] — [Koro](https://getkoro.app/blog/ai-model-photoshoot-for-meesho-sellers-complete-2026-guide-for-indian-brands/post.md)

**Sales uplift**
- Randomized field experiments on a large cross-border platform (not India, no image test): pre-sale chatbot +16.3% sales, search +2.9%, product description +2.1%, and an AI ad-title test showed -4.5%, not significant. Gains came through conversion, and returns did not worsen. [Hard, non-India] — [Fang et al., arXiv](https://arxiv.org/html/2510.12049v5)
- A 2025 SMU dissertation (not India) found model-image scenarios best for GMV and revenue lift, product lists better for ROI, and long-tail products a good target. [Hard-ish, non-India] — [SMU](https://ink.library.smu.edu.sg/etd_coll/803)
- A vendor roundup claims 17.6% higher conversion across 50 tests, with 34 favouring AI and 16 favouring real photos. No design or significance is given. [Vendor] — [Rewarx](https://www.rewarx.com/blogs/ai-vs-real-product-photos-ab-test-results)

**Indian adoption and competition**
- Snapdeal's Bharat Seller Report 2026, as reported by Inc42, says 44% of surveyed sellers do not use AI tools at all. [Press] — [Inc42, 18 August 2026](https://inc42.com/features/amazon-flipkart-meeshos-ai-focus-shifts-to-seller-side-stacks/)
- Amazon's seller assistant covers catalogue creation. Flipkart is piloting AI dashboards for sellers. Meesho runs an AI voice system handling up to 300,000 seller calls a day. Inc42 notes none disclose audited India-specific seller returns. [Press] — [Inc42](https://inc42.com/features/amazon-flipkart-meeshos-ai-focus-shifts-to-seller-side-stacks/)
- Flipkart took a majority stake in Minivet AI, whose tool creates images and videos from existing catalogues. [Press] — [Entrepreneur India](https://india.entrepreneur.com/?p=91776)
- Myntra reports AI cutting seller onboarding to one to two days and catalogue creation to about four hours. Date unclear. [Press] — [NewsBytes](https://www.newsbytesapp.com/news/science/myntra-speeds-seller-onboarding-and-catalog-creation-with-ai/tldr)

### Inferences
- **Cost per SKU [Estimate]:** assume 4 final images per SKU and 3 attempts per keeper, so 12 generations. At 2K on `gemini-nano-banana-2.1`: 12 × $0.0504 × ₹92 = **₹55.64 per SKU**. On the higher-tier `gemini-3-pro-image`: 12 × $0.134 × ₹92 = **₹147.94**. An 8-second video: 8 × $0.07 × ₹92 = **₹51.52**, or ₹103 with one retry. The three-attempt figure is my guess and would be higher for intricate zari work.
- **Cost saving is real only where the seller already pays for shoots.** Most small saree sellers do not shoot every design, so for them the honest benefit is "photos you never had" and any sales lift, not ₹1,500 saved per SKU.
- **Fabric fidelity is the trust issue.** A generated image that changes a border or zari pattern is misrepresentation in the seller's own shop. Require a side-by-side approval step and keep the original photo in the listing.
- **Positioning:** marketplaces serve listing inside their own walls. ZenZoo's edge is on the owner's WhatsApp, in-store screen and shopfront, tied to live stock.

### Gaps
- No independent measured uplift for AI model photos among Indian sellers. No India data on return rates.
- Lalaland's pricing page and Google's Virtual Try-On documentation both returned 404, so Lalaland's price and whether Google's API handles draped garments remain unknown.
- No independent saree quality test. Must be measured on real zari, bandhani, and printed sarees before promising.
- Per-seller adoption of generated images specifically: not found.

---

## WhatsApp sales agents answering stock and price questions in Indian languages

### Takeaway
A shop's own stock-and-price bot appears permitted under Meta's January 2026 rule because AI is ancillary to the shop's business, but Meta alone decides and the bot must stay on topic with a human route. Indian results are vendor-only. The best causal number comes from outside India and is meaningful only when the alternative was no reply at all.

### Cited Findings
- Meta's terms (section 4.7) bar "Providers and developers of artificial intelligence or machine learning technologies" including "general-purpose artificial intelligence assistants" from the platform "when such technologies are the primary (rather than incidental or ancillary) functionality being made available for use", with Meta deciding "in its sole discretion". [Hard] — [Meta Terms for WhatsApp Business Platform](https://www.facebook.com/legal/Meta-Terms-for-WhatsApp-Business-Platform)
- A business may use an AI provider as its Solution Provider but may not let Platform Data, including anonymized, aggregated or derived forms, be used to build or improve AI models. Fine-tuning for the business's exclusive use is allowed if data does not improve other models. [Hard] — [Meta Terms](https://www.facebook.com/legal/Meta-Terms-for-WhatsApp-Business-Platform)
- The new terms applied to new API users from 15 October 2025 and to all existing users from 15 January 2026. The aim was to remove assistants like ChatGPT and Perplexity. [Press] — [TechCrunch](https://techcrunch.com/2025/10/18/whatssapp-changes-its-terms-to-bar-general-purpose-chatbots-from-its-platform); [respond.io](https://respond.io/blog/whatsapp-chatbot-policy-2026)
- Automation is allowed in the 24-hour window with "prompt, clear, and direct escalation paths" to a human. [Hard, via earlier repo note] — [WhatsApp Business Messaging Policy](https://whatsappbusiness.com/policy/)
- Meta prices per delivered message. Each business phone number gets 1,000 free service messages a month, and service messages beyond that are charged from 1 October 2026. Utility messages inside an open window are no longer free as of 1 October 2026. Conversations started from a Click to WhatsApp ad are free for up to 7 days. [Hard] — [Meta pricing](https://developers.facebook.com/docs/whatsapp/pricing)
- Meta Business Agent is token-priced at $2.00 per million tokens, typically about 4-5 US cents a message. [Hard, via earlier repo note] — [Meta pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing.md)
- JioMart with Haptik: about 1,500 average daily orders, 15% conversion, and orders up 9 times since launch. [Vendor] — [Haptik via casestudies.com](https://www.casestudies.com/company/haptik/case-study/how-jiomart-handles-40-of-customer-support-on-whatsapp)
- Brother India with Haptik (English, Hindi, Tamil, Hinglish): a 60% increase in FAQ automation. This is a support result, not sales. [Vendor] — [Haptik](https://www.haptik.ai/resources/case-study/brother-india-pvt-ltd)
- Interakt projects a 20-25% lift in lead-to-sale conversion over 6-12 months with no named client. [Vendor, projection] — [Interakt](https://www.interakt.shop/whatsapp-ai-agents/ai-employee-on-whatsapp/)
- Flipkart and Sarvam built a voice-enabled bot for small retailers to place wholesale orders on WhatsApp in regional languages. No outcome data appeared, and the article returned an error when opened. [Press] — [MIT Sloan ME](https://www.mitsloanme.com/article/flipkart-brings-voice-led-wholesale-ordering-to-whatsapp-with-sarvam-ai/)
- Randomized experiment on a non-Indian cross-border platform: a pre-sale chatbot lifted sales 16.3% and conversion 21.7% against an "unavailable" auto-reply, and about 11.5% against human-only service (p<0.1). [Hard, non-India] — [Fang et al., arXiv](https://arxiv.org/html/2510.12049v5)

### Inferences
- A retailer's bot answering about its own stock and prices looks like "incidental or ancillary" AI, because the primary function is the shop's sales. The clause is not defined and Meta has sole discretion, so scope the bot tightly and refuse off-topic questions.
- Treat ZenZoo's risk carefully: if ZenZoo were judged the "AI Provider" and its bot the primary function of the WhatsApp number, that is the failure mode. Using each shop's own business number and shop-specific answers is the protective design. This is my reading, not legal advice.
- The 16.3% figure applies where messages otherwise go unanswered, which matches shops closed at night. Against a responsive owner, expect much less.
- Own-LLM replies cost far less than Meta's agent: a reply of 2,000 tokens in and 150 out on Gemini 3.1 Flash-Lite ($0.25/$1.50 per million) is about **₹0.067**, against about ₹4.14 for Meta Business Agent at 4.5 US cents × ₹92 [Estimate].
- Do not train shared models on customers' WhatsApp messages. The "derived forms" language forbids it.

### Gaps
- No controlled Indian result for a small retailer. No data on Indian-language answer accuracy for stock queries.
- The per-message Indian service rate above the 1,000 free messages was not retrieved.
- Post-January 2026 enforcement cases were not found.

---

## Vision: invoices, handwritten bills, stock counting, produce grading, defects, mandi slips, shelf audit

### Takeaway
Printed Indian document reading is now strong, at about 92-94% on Hindi and 84-89% on Tamil and Gujarati at page level, but no benchmark measures handwritten Indian bills. Every bill will need arithmetic cross-checks and a review screen. Counting from photos gets worse as quantity rises (about 20 items is a working limit, not a measured one), and grading is credible only through specialist vendors and for visual attributes.

### Cited Findings

**Invoices and handwriting**
- On Sarvam's own 6,909-sample Indic OCR bench: Sarvam Vision 2.1 scored Hindi 93.52, Tamil 87.70, Gujarati 88.87. Gemini 3.6 Flash scored Hindi 92.11, Tamil 84.58, Gujarati 83.68. Overall, Sarvam 87.39, Gemini 79.35, GPT 6 Astra 63.69, AWS Textract 4.64. The source material is newspapers, brochures, textbooks and historical writing, not bills. The benchmark is vendor-built. [Vendor benchmark] — [Sarvam](https://www.sarvam.ai/blogs/sarvam-vision-2-1); [Analytics Vidhya](https://www.analyticsvidhya.com/blog/2026/09/sarvam-vision-2-1-review/)
- Sarvam reports no accuracy for handwriting or for invoice extraction, and "old scan" is its weakest English category at 55.3. [Vendor, negative] — [Sarvam](https://www.sarvam.ai/blogs/sarvam-vision-2-1)
- Sarvam's price is ₹0.50 per page parse and ₹1.00 per page extraction. [Hard] — [Sarvam pricing](https://www.sarvam.ai/api-pricing)
- AI Accountant claims 93-99% field accuracy on messy kirana, transport and job-work bills with no dataset. [Vendor] — [AI Accountant](https://www.aiaccountant.com/blog/handwritten-invoice-processing-india)
- A study of handwritten Marathi legal documents reports incorrect extraction of handwritten dates by pipelines including vision-language models. [Hard, different domain] — [arXiv 2512.18004](https://arxiv.org/pdf/2512.18004)

**Stock counting**
- Large vision-language models "exhibit significant weaknesses as the number of objects increases". The abstract gives no threshold. A search excerpt says "typically fewer than 20" for good performance, which I could not confirm on the page, so treat 20 as a working limit and not a measured one. [Hard for the direction, unconfirmed for the number] — [LVLM-COUNT, arXiv 2412.00686](https://arxiv.org/abs/2412.00686)
- A compositional counting benchmark found that even the best model achieves modest accuracy. Models struggle with multiple object types. [Hard] — [arXiv 2510.04401](https://arxiv.org/pdf/2510.04401)
- Specialized object counting methods consistently outperform vision-language models on controlled benchmarks. [Hard] — [arXiv 2511.17722](https://arxiv.org/html/2511.17722v2)

**Produce grading**
- Intello Labs is reported to cut quality testing from 15 minutes to 2 minutes with over 95% accuracy, citing a NASSCOM COE-DSAI report. [Press, reporting a vendor-linked claim, STALE? undated, likely before 2024] — [IndiaAI summary via search](https://indiaai.gov.in/case-study/ai-for-quality-assaying-agricultural-products)
- A cardamom project with KCMPC reports accuracy of about 95% within months against about 70% for manual grading. The author works at Intello. This comes from a search excerpt of the ICAR article, whose full text I could not extract, and its date is unconfirmed. [Vendor-authored in an ICAR publication, STALE?] — [Indian Farming, ICAR](https://epubs.icar.org.in/index.php/IndFarm/article/download/89192/36525/228827)
- A NITI Aayog best-practice document describes Intello producing quality metrics from a smartphone photo. [Press/Govt, STALE? 2021] — [DMEO](https://dmeo.gov.in/sites/default/files/2021-08/Package1_Agriculture_CaseStudy2.pdf)
- AgNext claims 100+ commodities, 25 million tonnes analysed a year and logos such as HUL, ITC, NAFED and FCI, with no accuracy figures on the page. [Vendor] — [AgNext](https://agnext.com/)

**Shelf audit**
- ParallelDots ShelfWatch claims 95% accuracy, 97% on a confectionery case and 98% SKU-level availability accuracy, with reference deployments of 200,000+ general trade outlets and no pricing. It targets large manufacturers. [Vendor] — [ParallelDots](https://www.paralleldots.com/shelfwatch)

### Inferences
- **Why field accuracy must be multiplied out [Estimate]:** a 15-line bill with 5 fields per line has 75 fields. At 97% field accuracy, the chance of at least one error on a bill is 1 − 0.97^75 = **90%**. At 99% it is **53%**. Even at the top of the vendor's claim, you cannot post unreviewed.
- **The real product is cross-checks, not OCR:** quantity × rate = amount, line sum = total, GSTIN check digit, rate against the last purchase from that supplier, and item matching against the supplier's history. A bill passing all of these can be auto-accepted, and failures go to a review queue.
- **Moisture cannot be seen in a photo [Estimate, physics reasoning].** Use a moisture meter for that and vision only for visual attributes such as size, colour, breakage and foreign matter.
- **Counting:** do not promise stock count from a shelf photo. A safe narrow version is a single-layer tray with similar items, up to about 20. Stacked cartons are occluded and nothing can see through them.
- **Building produce grading from scratch is not sensible for ZenZoo.** Partner, and require a blind test on each buyer's commodity.

### Gaps
- A figure of 60% best-model counting accuracy appeared in search but could not be tied to a specific paper, so it is not used.
- No benchmark for handwritten Indian bills on any major model. ZenZoo should build a labelled set of about 200 real bills across Hindi, Tamil and Gujarati to get field-level numbers.
- No source found on reading mandi slips, or on defect detection for small manufacturers, including ice cream or crackers.
- I could not read the ICAR Indian Farming article: its PDF text was unextractable with available tools. The IndiaAI page body was also truncated on direct fetch, so its figures come from search excerpts.
- No grading-device or service prices were found. No independent trial of AgNext or Intello was found.

---

## Forecasting: festival and weather-driven demand at small scale

### Takeaway
At single-store item level simple methods are close to the best available, so the value is in the calendar and the weather signal, not in machine learning. Lining up last year's sales by days-to-festival is the method to beat, and I found no Indian small-business accuracy data.

### Cited Findings
- A peer-reviewed M5 commentary reports only 7.5% of teams beat an extremely simple benchmark, a finding its heading ties to exponential smoothing. [Hard, non-India] — [Kolassa](https://eprints.lancs.ac.uk/214016/1/Kolassainpress.pdf)
- A 2025 arXiv analysis says deep learning does not consistently outperform tree-based approaches on tabular, sparse or highly intermittent retail data. [Hard, non-India] — [arXiv 2506.05941](https://arxiv.org/html/2506.05941v1)
- A 2025 Vilnius thesis reports simple linear models producing forecasts comparable with resource-intensive methods on M5. [Academic, non-India] — [VU](https://epublications.vu.lt/object/elaba:229583059/229583059.pdf)
- A March 2026 report says February temperatures 6°C above normal lifted ice cream sales 25-30% year over year. It is a demand signal only, from an aggregator. [Press] — [Pulse](https://www.pulse.bot/retail/news/warm-february-fuels-30-surge-in-summer-product-sales-beverage-ice-cream-and-ac-makers-cheer-f113c565-a033-4ef5-adbc-0ad627963aef)
- Unseasonal rain is reported to hit demand for dairy-based summer products. [Press] — [Dairy News 7x7](https://dairynews7x7.com/news/unseasonal-rains-hit-demand-for-dairy-based-summer-products)
- Unilever uses weather inputs in its ice cream sales forecasting. No India wastage figure is given. [Press, not India-specific] — [NuFFooDS Spectrum](https://nuffoodsspectrum.in/?p=34522)
- BigBasket is reported to have cut food waste by nearly 25% since 2020 with AI inventory management. Not independently verified and not comparable to a small maker. [Press] — [IndiaAI](https://indiaai.gov.in/article/transforming-india-s-food-industry-impact-of-ai-in-2025)
- iFactory attributes a 50% forecast error cut and 25% inventory cut to unnamed FMCG deployments. Unsourced. [Vendor] — [iFactory](https://ifactoryapp.com/blog/demand-forecasting-ai-fmcg-india-inventory)
- Flipkart offers sellers demand forecasting and trend dashboards in pilot. [Press] — [Inc42](https://inc42.com/features/amazon-flipkart-meeshos-ai-focus-shifts-to-seller-side-stacks/)

### Inferences
- **Methods to use, in order:** (1) same festival-relative week last year × simple growth factor; (2) simple exponential smoothing for steady items; (3) a weather multiplier for weather-sensitive items, fitted per business from the owner's own data; (4) group by category and split down, since single items are often too sparse.
- **What not to claim:** a percent accuracy figure for a single SKU in a single store. I found no source, so promising one would be fabrication. Show forecast ranges (low, likely, high) and let the owner see how the range did at the end of each week.
- **Where AI adds value:** drafting the plain-language explanation and converting a festival calendar into dates per region. The number itself comes from arithmetic.

### Gaps
- No Indian small-business forecast accuracy data. No published result tying festival calendars to accuracy.
- A search summary said 73% of M5 product-store series were intermittent and 17% lumpy, but the source page could not be isolated, so the figure is not used.
- M5 paper's benchmark details could not be extracted with available tools. The 7.5% figure rests on the Kolassa search excerpt.

---

## Anomaly detection for fraud and leakage from POS and purchase data

### Takeaway
Clear rules (void after payment, discount over limit, unmatched returns, cost jumps) should come first. Machine-learned anomaly detection on a small shop's data will produce mostly false alarms. I found no credible false-positive benchmark for POS leakage.

### Cited Findings
- An IBM paper frames retail shrink as coming from intentional or unintentional cashier failure to scan, and notes false and true positive rates vary by weighting scheme. Actual rates were not seen. [Academic, STALE?] — [IBM Research](https://research.ibm.com/publications/a-pattern-discovery-approach-to-retail-fraud-detection)
- A patent application says existing cashier-fraud tools produce many false positives. [Interested party] — [USPTO 11580339](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/11580339)
- Infosys BPM reports a false positive rate of 0.08%, down from 0.45%, with a 65% cut in review rate, covering POS plus order handling. [Vendor, unknown scope] — [Infosys BPM](https://www.infosysbpm.com/industries/retail/case-studies/knocking-out-the-fraudsters-with-analytics.html)

### Inferences
- **Base-rate arithmetic [Estimate; all rates are assumptions]:** 30,000 bills a month, 0.1% truly fraudulent (30), detector catches 70% (21). At 1% false positives: 299.7 false flags and precision **6.5%**. At 0.2%: 59.9 false flags and precision **26%**. An owner will stop reading after the first week of 300 flags.
- **Fair expectation to set:** "Five things to check this week, ranked by rupees", not "fraud detected". Never name a staff member as a fraudster on the basis of a statistical flag.
- AI's actual role is ranking by rupee impact, writing the plain-language explanation, and spotting a repeating pattern across rule hits.

### Gaps
- No Indian retail leakage rate and no independent false-positive benchmark. The leakage rates in my idea card are assumptions.

---

## AI price and margin advice; "what to make next week"

### Takeaway
I found no evidence that AI pricing advice helps small Indian businesses. The money here is in a rule that notices cost rises not passed on and thin-margin items. Production planning is forecast plus recipe arithmetic. An LLM should only explain the plan.

### Cited Findings
- Flipkart offers sellers pricing intelligence in pilot dashboards, with no published outcomes. [Press] — [Inc42](https://inc42.com/features/amazon-flipkart-meeshos-ai-focus-shifts-to-seller-side-stacks/)
- Petpooja's Purchase Manager lets owners compare vendor prices before ordering. [Vendor, via earlier repo note] — [Petpooja blog](https://blog.petpooja.com/industry-business-guides/petpooja-purchase-manager-features-setup/)

### Inferences
- Small-seller data rarely shows enough price variation to estimate elasticity. So "AI optimal price" is not a credible claim. Margin floors and cost-change alerts are.
- For "what to make next week", the plan is: expected demand minus stock, adjusted for shelf life and batch size, then converted to raw material needs. All of it is arithmetic once the forecast is agreed.

### Gaps
- No search budget remained for pricing or production-planning studies. No evidence either way was collected.

---

## Voice ledger: spoken bookkeeping in Hindi, Tamil, Gujarati and code-mixed speech

### Takeaway
Hindi speech recognition is good enough for a confirm-before-save ledger, while Gujarati and Tamil error rates are about 2.6 and 2.8 times higher on the best model (12.8% and 14.2% against 5.0%). No benchmark measures shop noise, so voice input must always end in a short on-screen or read-back confirmation of name and amount.

### Cited Findings
- Voice of India (Josh Talks with AI4Bharat, 2026; 536 hours of unscripted telephonic speech, 15 languages, a metric called OI-WER that accepts spelling variants). Hindi / Tamil / Gujarati OI-WER: Sarvam Audio 5.0 / 14.2 / 12.8, Gemini 3 Pro 6.0 / 15.7 / 15.8, Saarika 2.5 6.2 / 14.9 / 14.0, ElevenLabs Scribe v2 7.7 / 20.4 / 21.2, GPT-4o Transcribe 34.0 / 64.2 / 98.2. [Hard, independent benchmark; note Josh Talks also wrote a report on ElevenLabs] — [Voice of India](https://voiceofindiablogs.ai.joshtalks.com/)
- The same benchmark reports error rates roughly 2× higher in the lowest audio-quality quartile than the highest. It gives no code-switching numbers. [Hard] — [Voice of India](https://voiceofindiablogs.ai.joshtalks.com/)
- Humyn Labs' BRIDGE report (May 2026) has ElevenLabs Scribe v2 lowest overall at 10.6% WER, with Deepgram Nova-3 best on code-switched speech. This conflicts with Voice of India's leader, and the two use different datasets and metrics. [Press] — [pc-tablet](https://pc-tablet.com/?p=191224)
- Deepgram reports Hinglish WER from 26.97% to 69.53% on identical audio, citing SwitchLingua. [Vendor] — [Deepgram](https://deepgram.com/blog/hinglish-voice-ai-speech-recognition)
- Gnani reports 22.0% WER for Hindi rural telephony on its own model. Standard WER is not comparable with OI-WER. [Vendor, via earlier repo note] — [Gnani](https://gnani.ai/resources/research/benchmarking-indic-asr-models-a-technical-deep-dive)
- AI4Bharat's LAHAJA shows performance declining for speakers from North-East and South India on Hindi. [Hard] — [arXiv 2408.11440](https://arxiv.org/pdf/2408.11440v1.pdf)
- Sarvam speech-to-text costs ₹0.49 a minute. [Hard] — [Sarvam pricing](https://www.sarvam.ai/api-pricing)

### Inferences
- **Sentence risk [Estimate, assuming independent word errors, which real errors are not]:** a 12-word utterance at 5% has a 46% chance of at least one wrong word; at 10% (noisy Hindi) 72%; at Tamil 14.2%, 84%; Tamil noisy at 28.4%, 98%. Only 3 words really matter (name, amount, credit or paid): those fail 14%, 27%, 37% and 63% of the time.
- **Design:** constrain to the shop's own customer list and spoken numbers, show a card ("Ramesh ko ₹5,000 udhaar?") and confirm by tap. Without a confirmation step, this should not ship.
- **Language rollout:** Hindi first, Gujarati and Tamil only after testing in shops.

### Gaps
- No benchmark for noisy Indian shops, or for numbers and proper names within speech. No Vistaar or Saaras code-mix WER was found.

---

## AI document work: contracts, GST notices, reply drafting, loan packs

### Takeaway
AI is excellent at reading a notice and pulling out the deadline, amount and section. It must never generate case law for a tax reply: Indian courts have repeatedly penalised fake AI citations in GST matters in 2025-26. Treat this as a draft for a chartered accountant, not a filing engine.

### Cited Findings
- *Faiz Enterprise v State Tax Officer* (Gujarat HC, August 2026): registration cancellation and related orders quashed because the officer relied exclusively on AI-generated case law, some non-existent. Instructions dated 18 August 2026 require independent verification from primary sources, reading the verbatim judgment, and human oversight, and state the issuing authority remains responsible whatever tools are used. The court said violation would amount to contempt. [Press reporting court record] — [Law Street](https://lawstreet.co/judiciary/gujarat-hc-quashes-gst-order-based-on-fake-ai-case-laws-mandates-ai-safeguards)
- *Marhabba Overseas v Union of India* (Gujarat HC, reported March 2026) challenged a Central GST order over reliance on non-existent AI-generated citations. A search excerpt quotes the court calling the reasoning "flawed and deceptive", but that phrase was not visible on the page I opened, so check the order before quoting it. [Press] — [TaxGuru](https://taxguru.in/goods-and-service-tax/gst-order-questioned-relying-non-existent-ai-generated-citations.html)
- A separate Gujarat HC division bench decision, reported 30 August 2026, concerned a State Tax Officer's GST order that relied on a non-existent case, *State of Gujarat v. Aarbee Structures Pvt. Ltd.* The parties are behind a paywall, and it may be the Faiz Enterprise matter above. [Press] — [Taxscan](https://www.taxscan.in/top-stories/gujarat-hc-directs-strict-compliance-with-ai-guidelines-after-gst-officer-cites-non-existent-ai-generated-judgments-read-order-1450560)
- *J.M. Jain* (Delhi HC, November 2025) cautioned the department on fake AI citations while upholding the notice. [Press] — [LiveLaw](https://livelaw.in/amp/high-court/delhi-high-court/issuing-scn-after-independent-scrutiny-of-income-tax-records-valid-cautions-against-ai-citations-delhi-hc-311398)
- A report says the Punjab and Haryana HC nullified a GST notice prepared using AI without independent application of mind (July 2026), and a single source reports the Supreme Court setting aside a ₹425.28 crore customs penalty over nonexistent cases (September 2026). Neither was verified. [Press, weak] — [TaxHeal](https://www.taxheal.com/?p=116323)

### Inferences
- A reply filed by a taxpayer with fake citations carries a real risk, by the same reasoning the courts applied to officers.
- **Safe scope:** extract notice facts, reconcile against ZenZoo's own records, list the documents needed, and draft factual text. Case law is off by default, and any citation must be supplied by a professional.
- A loan pack is largely reporting from the books, not AI work.

### Gaps
- No accuracy study of AI reading GST notices. No search budget for contract review or loan-pack tools. Liability for a software vendor's draft is unaddressed in sources found.

---

## Running cost per business with tiered routing

### Takeaway
A small single-store user costs about ₹350 a month in AI and messaging if voice calls are included, and about ₹1,300 for a busier one. Voice calling and bill extraction dominate. Since Indian billing software sells for about ₹300 a month, AI must be metered or sold as a paid add-on, and image generation must be pay-per-use.

### Cited Findings
- Claude: Haiku 5.5 $0.10/$0.50, Sonnet 5.5 $2/$10, Opus 5.5 $4/$20 per million input/output tokens. The Batch API gives 50% off. [Hard] — [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- Gemini: 3.1 Flash-Lite $0.25/$1.50, 3.8 Flash $0.75/$3.75 rising to $1.50/$7.50 on 1 January 2027, 3.1 Pro preview $2/$12. [Hard] — [Google AI pricing](https://aistudio.google.com/docs/pricing)
- Sarvam 105B costs ₹15/₹60 per million tokens. STT ₹0.49 a minute. Extraction ₹1.00 a page. [Hard] — [Sarvam pricing](https://www.sarvam.ai/api-pricing)
- myBillBook is ₹3,490-3,990 a year (about ₹291-333 a month). Vyapar desktop is about ₹3,399 a year. [Vendor/Competitor, via earlier repo note] — [myBillBook](https://mybillbook.in/pricing-plans); [Accountune](https://accountune.com/vyapar-vs-accountune-vs-mybillbook)

### Inferences

**Tiered routing [Estimate]** (at ₹92 per dollar, per million tokens input/output)

| Tier | Use | Model | ₹/M in | ₹/M out |
|---|---|---|---|---|
| 0 | Reports, reminders, rule alerts, forecasts | SQL and statistics | 0 | 0 |
| 1 | WhatsApp replies, ledger parsing | Claude Haiku 5.5 / Sarvam 105B / Gemini 3.1 Flash-Lite | 9.2 / 15 / 23 | 46 / 60 / 138 |
| 2 | Daily owner digest | Gemini 3.8 Flash | 69 now, 138 from 1 Jan 2027 | 345, then 690 |
| 3 | Notices and contracts | Claude Sonnet 5.5 / Gemini 3.1 Pro preview | 184 / 184 | 920 / 1,104 |

Indian-language quality varies by tier and model and must be tested before routing.

**Monthly cost for one small business [Estimate; volumes are assumptions; ex-GST and partner markup; token counts assumed]**

| Item | Volume | Unit cost and working | ₹ |
|---|---|---|---|
| WhatsApp AI replies | 300 | 2,000 in + 150 out on Flash-Lite = ₹0.0667 | 20.01 |
| Bill extraction | 100 pages | Sarvam ₹1.00 | 100.00 |
| Voice ledger STT | 200 × 12 sec = 40 min | ₹0.49/min | 19.60 |
| Ledger parsing | 200 | 500 in + 100 out on Flash-Lite = ₹0.0253 | 5.06 |
| Daily owner digest | 30 | 4,000 in + 500 out on Gemini 3.8 Flash at Jan 2027 price = ₹0.897 | 26.91 |
| GST notice | 0.2 | 30,000 in + 3,000 out on Sonnet 5.5 = ₹8.28 | 1.66 |
| Collection reminders | 60 accounts × 3 | ₹0.115 utility template | 20.70 |
| AI collection calls | 20 | 90 sec = ₹7.60 | 152.00 |
| **Total** | | | **₹345.94** |

- A busier business (1,500 replies, 400 bills, 800 voice entries, 600 reminders, 80 calls) comes to about **₹1,306** with the same unit costs.
- Voice calls are 44% of the small case and bill extraction 29%.
- Gemini 3.1 Flash-Lite reading a bill would cost about ₹0.145 instead of ₹1.00 (assuming 1,500 tokens in, 800 out), but its accuracy on bills is unmeasured. Test both.
- Image generation is excluded: 20 new SKUs a month × ₹55.64 = **₹1,113**. Bill it per image pack.
- ₹346 of AI cost exceeds the whole monthly price of low-end Indian billing software. Hence: base plan with tier 0 only, paid packs for calls, images and bills.

### Gaps
- Actual token usage, retry rates and partner markup are unmeasured. WhatsApp service-message prices over 1,000 free per number were not retrieved.

---

## Which AI ideas are demonstrably better than a simple rule?

### Takeaway
AI clearly wins only where the input is unstructured: photos of paper and garments, free speech, and free-text Indian-language messages. For numbers already in the database, a rule or simple statistic is enough and usually better.

### Cited Findings
- Simple statistical benchmarks are hard to beat at retail item level. [Hard, non-India] — [Kolassa](https://eprints.lancs.ac.uk/214016/1/Kolassainpress.pdf)
- Generative AI's effects ranged from 0% to 16.3% across workflows depending on its marginal contribution over existing practice, and were largest for pre-sale service. [Hard, non-India] — [Fang et al., arXiv](https://arxiv.org/html/2510.12049v5)
- Specialised counters outperform general vision models at counting. [Hard] — [arXiv 2511.17722](https://arxiv.org/html/2511.17722v2)

### Inferences

| Idea | Verdict | What is enough, or why AI wins |
|---|---|---|
| Payment reminders | **Rule** | A scheduled WhatsApp template with amount and link does most of it |
| Handling replies and calls for non-responders | AI, unproven | Understands "next Friday, half now"; uplift unknown |
| Bill capture from paper | **AI** | No rule can read handwriting, but rules must check the result |
| Spotting a supplier overcharge | **Rule** | Compare with last price once the bill is captured |
| Model photos from flat-lay | **AI** | No rule alternative; the real alternative is a photoshoot |
| Stock and price questions | Mixed | Buttons and exact-match work for known items; AI wins on free text and voice notes |
| Voice ledger | **AI** | Requires speech recognition, plus tap to confirm |
| Festival and weather forecast | **Rule/stats** | Festival-aligned last-year × growth; AI explains |
| Leakage detection | **Rule** | Void, discount and return rules; AI ranks and explains |
| Pricing advice | **Rule** | Cost-rise and margin-floor alerts |
| Production plan | **Arithmetic** | Forecast − stock, batch size, shelf life |
| Reading a GST notice | **AI** | Extraction from long official prose; never citation generation |
| Photo stock count | **Neither yet** | Manual or specialist counters above about 20 items |
| Moisture and hidden quality | **Neither** | Needs a physical meter or lab test |
| Visual produce grading | AI through specialists | Generic LLM vision is unvalidated |

### Gaps
- No head-to-head tests of any of these in Indian small businesses were found. The verdicts combine cited benchmarks and my reasoning.

---

## AI idea cards

### Takeaway
Ten cards follow, ordered by how quickly an owner sees money and how strong the demo is. Three are the pitch trio: **Bill Check** (catches a supplier overcharge from a photo of a handwritten bill), **Saree on Model** (flat photo becomes a model photo on the table), and **Vasooli Agent** (a Tamil or Hindi call to a chosen phone that writes a promise date into the ledger). All rupee figures below are my estimates with stated assumptions. No Indian study supports them, and the module should show the owner their own actuals.

### Cited Findings
Evidence, with sources, is in the sections above. Competitor status relies on the vendor pages cited there and on the earlier repo research. "Not verified" means I did not search that competitor set within the budget.

### Inferences

#### 1. Vasooli Agent (collections)
- **Owner's words:** "Lakhs are stuck in udhaar. Calling people myself is awkward, and I forget who said what."
- **Rupee impact [Estimate]:** Credit sales ₹10,00,000 a month. Each day cut from average collection time releases ₹10,00,000 / 30 = ₹33,333 in cash, worth ₹500 a month at an assumed 18% a year cost of money. Assume 5 days faster: ₹1,66,667 cash released and ₹2,500 a month saved. Assume bad debts fall from 2% to 1.5%: ₹5,000 a month. **Total ₹7,500 a month plus ₹1.67 lakh one-time cash, against about ₹249 running cost.** The 5 days and 0.5 point are assumptions, and most may be achieved by reminders alone.
- **Simple alternative:** Scheduled WhatsApp reminders. Ship those first. AI adds value only for people who ignore them and when a reply needs to be understood.
- **Reliability:** Unproven uplift. Agent limited to ledger facts and four outcomes. Voice errors in Tamil are about 2.8 times Hindi.
- **Running cost:** 60 accounts × 3 WhatsApp reminders at ₹0.115 = ₹20.70; 15 accounts × 2 calls × ₹7.60 = ₹228. **About ₹249 a month.**
- **Competitors:** Razorpay and Gnani, Exotel, DPDzero and others exist, mostly for lenders. High confidence they exist; low confidence any is priced or designed for a small trader's udhaar.
- **Data needed:** Customer ledger with phone numbers, dated invoices, consent record, A2P-declared number.
- **60-second demo:** (0-10s) Show the owner's overdue list with total: "₹4,82,000 is out." (10-25s) Tap one name, and his phone rings in Hindi or Tamil from a declared number. If declaration is not yet done, use WhatsApp or in-app voice. (25-45s) Owner plays debtor and says "Friday ko aadha de dunga." (45-60s) Ledger updates live: "Promise: ₹6,000 on Friday. Reminder set." Say: "This call cost ₹8."

#### 2. Bill Check (handwritten purchase bill plus overcharge catch)
- **Owner's words:** "Supplier bills are handwritten. Nobody checks whether the rate went up. I find out when margin falls."
- **Rupee impact [Estimate]:** Purchases ₹20,00,000 a month. Assume checks catch overcharges or rate creep of 0.5% = ₹10,000 a month. Data entry saved: 100 bills × 5 min = 8.3 hours × ₹100 an hour = ₹833. **About ₹10,800 a month.** The 0.5% is an assumption and needs real testing.
- **Simple alternative:** Staff type it in. A person typing does not compare every rate against history, while capturing automatically makes this check free.
- **Reliability:** No handwritten-bill benchmark. Expect most bills to have at least one error before checks, so arithmetic and last-price checks must run, and low-confidence fields must be shown for review.
- **Running cost:** ₹1.00 a page on Sarvam extraction, or an estimated ₹0.145 on Gemini 3.1 Flash-Lite. **About ₹100 a month for 100 bills.**
- **Competitors:** AI Accountant claims handwritten bill reading (vendor). Petpooja compares vendor prices before ordering. Combined capture and overcharge alerts: not verified, medium confidence that it is uncommon.
- **Data needed:** Supplier list, past purchase rates, item master, and photos of real bills.
- **60-second demo:** (0-10s) Owner hands over a real, handwritten supplier bill. (10-25s) Photograph it, and lines appear in the app, with the unclear digit highlighted. (25-45s) Red flag: "Rate for Maida: ₹38/kg. Last 5 bills: ₹35. Extra ₹1,500 on this bill." (45-60s) One tap sends the supplier a polite WhatsApp query. Say: "You just got back the cost of ZenZoo for months."

#### 3. Saree on Model (catalogue studio)
- **Owner's words:** "My sarees look ordinary on the table. Shoot is ₹1,500 per design, so I don't shoot."
- **Rupee impact [Estimate]:** Forty new designs a month. If shot at an assumed ₹1,500: ₹60,000. AI at ₹55.64 per SKU: ₹2,226. **Saves ₹57,774 only if the owner would otherwise shoot.** Otherwise, assume 5% more sales on ₹5,00,000 online and WhatsApp sales at a 30% margin = **₹7,500 a month**. The non-India experiments on generative AI ranged from 0% to 16% by workflow, so 5% is a guess, not evidence.
- **Simple alternative:** Phone photo on a mannequin or flat-lay. AI makes a worn look that a phone shot cannot.
- **Reliability:** Fabric fidelity risk on zari and borders. Human approval and original photo always shown. Saree quality is unmeasured, so test before selling.
- **Running cost:** ₹55.64 per SKU at 2K, or ₹1,113 for 20 SKUs a month. Video about ₹52 per clip. **Bill per pack.**
- **Competitors:** Many: FASHN, Botika, FlixStock (not India-priced), saree-specific startups, Flipkart with Minivet, and Amazon's assistant. High confidence. Differentiator is connection to live stock and WhatsApp sharing.
- **Data needed:** A clear flat-lay photo, fabric type, and consent for any model likeness used.
- **60-second demo:** (0-10s) Spread a saree on the counter and take a photo. (10-35s) A model appears in that saree, with original beside it. (35-50s) Choose a regional look, such as Tamil or Gujarati drape, and regenerate. (50-60s) Tap once, and the image goes to 200 WhatsApp buyers as a catalogue card with live stock. Say: "Rs 56 versus Rs 1,500."

#### 4. WhatsApp Dukaan Assistant (stock and price)
- **Owner's words:** "Customers message at night asking price and if it's in stock. By morning they've bought elsewhere."
- **Rupee impact [Estimate]:** 600 enquiries a month, 100 answered too late. Assume 10% of those convert on an ₹1,200 order at 25% margin: 100 × 0.10 × ₹1,200 × 0.25 = **₹3,000 a month.** The non-India experiment suggests the gain is largest against no reply at all.
- **Simple alternative:** WhatsApp Business quick replies, or a button menu. AI wins on free-text and voice notes like "laal wali silk saree hai kya?"
- **Reliability:** Stock and price must be read straight from the database, and the LLM only phrases the answer. Indian-language accuracy unmeasured. Human handover required by WhatsApp policy.
- **Running cost:** 1,800 replies × ₹0.0667 = **₹120 a month**, plus any Meta service message charges above 1,000 free per number.
- **Competitors:** Interakt, AiSensy, Haptik and Meta Business Agent. High confidence. Live link to batch stock at this price: not verified.
- **Data needed:** Item master with live stock and price, WhatsApp Business number per shop, opt-in.
- **60-second demo:** (0-15s) Owner sends a Hindi voice note from his own phone: "Laal silk saree ₹3000 ke andar hai?" (15-40s) The reply arrives with three matching in-stock sarees, photos and prices. (40-50s) Ask something off-topic, and it politely declines and offers a human. (50-60s) Show the stock count change as a reservation is made.

#### 5. Bol Ke Khata (voice ledger)
- **Owner's words:** "During rush I don't write udhaar down, and later I forget."
- **Rupee impact [Estimate]:** Assume one missed ₹500 credit entry a week recovered: ₹2,000 a month. Time saved: 40 entries a day × 40 seconds × 30 days = 13.3 hours × ₹100 = ₹1,333. **About ₹3,300 a month.** Assumptions unverified.
- **Simple alternative:** Type or tap in the app. Voice wins when hands are busy.
- **Reliability:** Hindi strong, Tamil and Gujarati weaker. Noise can double errors. Always confirm name and amount on screen.
- **Running cost:** 200 entries × 12 seconds = 40 min × ₹0.49 = ₹19.60, plus ₹5.06 parsing. **About ₹25 a month.**
- **Competitors:** Not verified. Adjacent: Flipkart and Sarvam voice ordering, Meesho's voice system. Low confidence.
- **Data needed:** Customer list with names and nicknames, item list, and a mobile microphone.
- **60-second demo:** (0-15s) Owner holds the phone in the noisy shop and says "Ramesh ko paanch hazaar udhaar, Diwali ke baad dega." (15-35s) The card appears: Ramesh Kumar, ₹5,000, credit, due 15 November. (35-45s) Tap to confirm. (45-60s) His balance and the reminder schedule update. Ask the owner to try with a customer's name.

#### 6. Agle Hafte Kya Banayein (festival and weather planner)
- **Owner's words:** "Before Diwali I either run out or sit on stock for a year. In a hot week, ice cream finishes by noon."
- **Rupee impact [Estimate]:** Cracker reseller buying ₹20,00,000 for the season with 15% left over. Cutting the leftover by 3 points frees ₹60,000; at 18% a year that is ₹10,800, plus storage and damage avoided. Ice cream maker with ₹5,00,000 monthly production: cutting waste from 4% to 3% saves **₹5,000 a month**. These are assumptions.
- **Simple alternative:** Same festival-week last year × growth. This is what the system actually uses. AI writes the plan in plain language and handles dates and regional calendars.
- **Reliability:** Show ranges, not promises. No Indian accuracy evidence. Needs at least one full festival cycle of sales, or owner-entered memory ("last Diwali I sold about 400 boxes").
- **Running cost:** Mostly tier 0. Daily digest at ₹26.91 a month. **Under ₹50 a month**, plus any weather data fee, which I did not price.
- **Competitors:** Flipkart seller pilot, FMCG vendors. Small-business version not verified. Medium confidence that it is uncommon.
- **Data needed:** 12+ months of sales by item, recipes or bills of material, batch size, shelf life, and location.
- **60-second demo:** (0-15s) Open with next Saturday: "Heat wave forecast, 41°C." (15-35s) The plan shows extra mango kulfi with raw-material quantities and milk order. (35-50s) Slide the temperature to 34°C and watch the plan change. (50-60s) One tap sends the indent to the supplier. Say: "This came from your own last 12 months."

#### 7. Leakage Watch
- **Owner's words:** "I know something's going missing, but I can't check every bill."
- **Rupee impact [Estimate]:** Sales ₹15,00,000 a month, assumed leakage of 0.5% = ₹7,500, and half caught = **₹3,750 a month**. There is no Indian leakage figure to test this against.
- **Simple alternative:** Rules on voids, discounts, unmatched returns, and cash shortfalls. These do the catching. AI ranks by rupees and writes one plain sentence.
- **Reliability:** Keep it to five items a week and describe them as "worth checking". Assume most flags will be innocent.
- **Running cost:** Tier 0 plus a few explanations. **Under ₹30 a month.**
- **Competitors:** Enterprise tools exist (Infosys BPM, Megaputer). Small-retail versions not verified. Low confidence.
- **Data needed:** POS bills with cashier ID, voids, returns, discounts, cash count, purchase vs stock movement.
- **60-second demo:** Using the owner's own last month, (0-20s) show "Top five to check", with rupees beside each. (20-40s) Open one: "12 voids after payment, 9 of them on one cashier's evening shift." (40-60s) Tap to see those bills. Say: "No one is accused. You just know where to look."

#### 8. GST Notice Saathi
- **Owner's words:** "A notice arrives. I don't understand it, and I fear missing the date."
- **Rupee impact [Estimate]:** Infrequent. Assume ₹1,500 of chartered accountant time saved per notice, one to two notices a year. The main value is not missing a deadline, which I have not quantified. Low-priced add-on or part of a higher plan.
- **Simple alternative:** Send it to your accountant by WhatsApp. AI gives an immediate plain-language answer and pulls the relevant books, then still sends it to the accountant.
- **Reliability:** Strong at extraction (expected, not benchmarked for GST notices). Case-law generation is off. Every draft must be reviewed.
- **Running cost:** About **₹8.28 per notice** on Sonnet 5.5, assuming 30,000 tokens in and 3,000 out.
- **Competitors:** Not verified. Low confidence.
- **Data needed:** Notice PDF, GST returns, purchase and sale registers.
- **60-second demo:** (0-15s) Upload a real or sample notice. (15-35s) "Reply by 22 November. They say ₹1,18,000 ITC mismatch for March." (35-50s) The app shows the 3 purchase bills behind the mismatch from the owner's own books. (50-60s) A draft factual reply opens, watermarked "for your CA to check". Say: "No made-up judgments, ever."

#### 9. Lot Grader (agri processors, via a partner)
- **Owner's words:** "The mandi supplier says Grade A; I pay Grade A and get Grade B."
- **Rupee impact [Estimate]:** Purchases ₹50,00,000 a month. Assume 5% of lots over-graded by one grade at an 8% price difference: 5% × ₹50,00,000 × 8% = **₹20,000 a month**. Assumptions unverified.
- **Simple alternative:** Manual sampling and sieving, plus a moisture meter. Vision adds speed and a photo record for disputes.
- **Reliability:** About 95% is claimed by vendors in older reports; no independent test. Commodity-specific training needed. Cannot judge moisture from a photo.
- **Running cost:** Partner pricing not found. Generic vision at about ₹0.15-0.76 per photo is unvalidated, so do not sell it as grading.
- **Competitors:** AgNext and Intello Labs. High confidence for large buyers.
- **Data needed:** Standard grade definitions, labelled sample photos per commodity, and lot records.
- **60-second demo:** (0-15s) Spread a sample on a white sheet and take a photo. (15-40s) Grade, broken percentage and foreign matter appear beside the photo, using a partner model. (40-50s) Compare it with the supplier's stated grade. (50-60s) Price deducted automatically on the purchase entry. Only demo a commodity tested in advance.

#### 10. Margin Guard
- **Owner's words:** "Cost went up, I kept the same selling price, and I only noticed months later."
- **Rupee impact [Estimate]:** Monthly sales ₹10,00,000; ₹1,00,000 of it on items where cost rose 4% unnoticed = ₹4,000 a month of margin lost. If half can be recovered through price: **₹2,000 a month**.
- **Simple alternative:** This is a rule: cost change against selling price. AI only writes the note. Do not sell it as "AI optimal pricing".
- **Reliability:** High for the alert, since it is arithmetic. Not reliable for suggesting the best price.
- **Running cost:** Part of the daily digest, about **₹27 a month**.
- **Competitors:** Flipkart pricing intelligence pilot, Petpooja vendor price comparison. Medium confidence that a similar alert is common in Indian software.
- **Data needed:** Purchase rates per batch, selling price, item master.
- **60-second demo:** (0-20s) Open "Costs that moved, prices that did not." (20-40s) "Basmati 1kg: cost up ₹6 since August. You have lost ₹3,240." (40-60s) Tap to raise by ₹5, and the shelf label and POS price update. Say: "That number came from your own bills."

### Gaps
- Every rupee impact above rests on assumed rates. None has been measured in an Indian small business.
- Competitor status for cards 5, 7 and 8 was not researched within budget.
- Demos that place a phone call require the A2P declaration to be in place, or a WhatsApp or in-app alternative.
- Not researched for lack of budget: price and elasticity studies, contract-review tools, loan-pack tools, weather data pricing, defect detection and mandi-slip reading.
