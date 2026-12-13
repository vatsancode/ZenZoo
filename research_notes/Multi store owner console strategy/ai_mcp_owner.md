# AI assistants, agents and MCP connectivity for multi-store commerce owners (state as of November 2026)

**How to read the evidence labels.** [E] = earnings call or SEC filing (company-stated, but on the record). [V] = vendor press, docs or marketing. [I] = independent: academic paper, standards body, or independent trade reporting. [S] = secondary blog or aggregator. "(excerpt)" means I read the claim only through a search-result summary and did not open the page; where that summary did not tie a claim to one page, I list the likely pages. Treat (excerpt) items as leads to verify.

**Research limit.** The session's web search budget ran out before the last batch of queries, so eight planned searches never ran. Each affected topic is listed under its section's Gaps. I did not try to work around the limit. Repo paths below refer to the ZenZoo codebase at commit f811b3f.

## 1. What do the leading commerce assistants actually do as of late 2026?

### Takeaway
Every major POS or commerce platform now has a chat layer over its own data, and the leaders (Shopify, Square, Toast) have moved to proactive suggestions plus drafted actions that a person approves. Evidence of real owner impact is thin and almost entirely vendor-reported; the most credible signals are usage growth at Shopify and the finding that owners mostly want a plain daily briefing and sales answers.

### Cited Findings

**Shopify Sidekick and Pulse**
- [E] Sidekick daily active merchants rose 3.7x year over year in Q3 2026 and daily sessions 4.2x; management called it "overwhelmingly the most widely used tool for our merchants to run their business" — [Shopify Q3 2026 call](https://www.fool.com/earnings/call-transcripts/2026/11/03/shopify-shop-q3-2026-earnings-call-transcript/)
- [E] Sidekick created about two-thirds of all Shopify Flows in Q3 — [Shopify Q3 2026 call](https://www.fool.com/earnings/call-transcripts/2026/11/03/shopify-shop-q3-2026-earnings-call-transcript/)
- [E] Sidekick's onboarding guide produced an 8% lift in merchants reaching 5 sales within 15 days, and a post-first-sale "dynamic conversion guide" produced a 3% lift in reaching the next 5 orders within 60 days. Method not described. These are the closest thing to outcome numbers I found for any vendor — [Shopify Q3 2026 call](https://www.fool.com/earnings/call-transcripts/2026/11/03/shopify-shop-q3-2026-earnings-call-transcript/)
- [V, excerpt] Pulse is the proactive surface: up to 5 suggested actions at a time as cards on Home; selecting one opens a conversation and builds a to-do list. It requires owner or admin access and Shopify Network Intelligence, and is "available only to some stores with recent sales activity" — [Shopify Help: Pulse](https://help.shopify.com/en/manual/ai-powered-tools/sidekick/pulse), [Changelog](https://changelog.shopify.com/posts/proactive-business-recommendations-from-sidekick)
- [S, conflict] Blogs disagree on Pulse availability ("All merchants" versus "early access"). The Help Center wording above should win — [Presta](https://wearepresta.com/shopify-sidekick-features-2026-the-merchants-guide-to-agentic-commerce/), [100xElevate](https://100xelevate.com/insights/shopify-editions-2026/)
- [V, excerpt] Sidekick does not change a live store without approval, and works within the logged-in user's permissions — [Shopify Enterprise blog](https://www.shopify.com/enterprise/blog/sidekick-ai-enterprise), [Shopify Help: Pulse](https://help.shopify.com/en/manual/ai-powered-tools/sidekick/pulse)
- [E] Pulse was not mentioned on the Q3 call — [Shopify Q3 2026 call](https://www.fool.com/earnings/call-transcripts/2026/11/03/shopify-shop-q3-2026-earnings-call-transcript/)
- [S] The "boost sales 40%" headline circulating on third-party blogs has no support I could find; do not use it — [Presta](https://wearepresta.com/shopify-sidekick-features-2026-the-merchants-guide-to-agentic-commerce/)

**Square AI, Managerbot, Squaremates (Block)**
- [E] Managerbot was renamed Squaremates in October 2026 with "an entirely new architecture" and is generally available in the US. It runs multi-step work such as staff analyses, drafting win-back and holiday campaigns, and preparing purchase orders for food and beverage sellers. The letter describes preparing orders, not placing them — [Block Q3 2026 letter](https://www.sec.gov/Archives/edgar/data/0001512673/000162828026069513/q32026shareholderletter.htm)
- [E] Planned, not shipped: an Apps platform tied to Square data and staff permissions, and procurement agents that manage inventory and order from suppliers. The letter gives no Squaremates adoption, usage or ROI figures and does not mention multi-location — [Block Q3 2026 letter](https://www.sec.gov/Archives/edgar/data/0001512673/000162828026069513/q32026shareholderletter.htm)
- [I] Managerbot monitors stock, sales velocity and external signals such as weather and local events, generates schedules and drafts campaigns. "Any write action is prompted to the user to approve," with a visual preview of each change — [VentureBeat](https://venturebeat.com/data/block-introduces-managerbot-a-proactive-square-ai-agent-and-the-clearest)
- [I] Architecture: Anthropic Sonnet and OpenAI GPT models behind Block's harness, which progressively discloses tools across hundreds of skills in one loop. Block reports "very meaningful lift" from generated campaigns but declined to share figures, and regulated areas have "strict guardrails" — [VentureBeat](https://venturebeat.com/data/block-introduces-managerbot-a-proactive-square-ai-agent-and-the-clearest)
- [S, excerpt] Third-party analysis says Managerbot crossed 1 million active sellers. Not corroborated in Block's Q3 letter — [TIKR](https://www.tikr.com/blog/block-beat-q1-2026-estimates-the-ai-intelligence-play-could-be-just-getting-started), [Yahoo](https://sg.finance.yahoo.com/news/blocks-square-ai-push-chatgpt-150600038.html)

**Toast IQ**
- [I] From January to March 2026 more than 179,000 users engaged with Toast IQ across a dataset of over 125,000 locations. Prompt topics: sales and revenue 47%, menu and inventory 34%, guests and marketing 32%, operations and reporting 29%; margin topics include labor (13%) and voids, comps and loss prevention (12%). The most representative prompt was "Create a short, easy-to-read daily briefing for my restaurant" — [Food On Demand](https://foodondemand.com/06102026/margin-protection-emerges-as-top-use-case-for-toast-iq/)
- [E, excerpt] 40,000 weekly active locations as of May 2026, about one in four of 171,000 live locations — [Toast Q1 2026 call](https://www.fool.com/earnings/call-transcripts/2026/05/07/toast-tost-q1-2026-earnings-call-transcript/), [TIKR](https://www.tikr.com/blog/toast-stock-q1-2026-earnings-preview-what-ebitda-locations-and-toastiq-must-deliver)
- [E] On the Q3 call management said monthly actives keep growing but that Toast does not share exact usage data — [Toast Q3 2026 call](https://www.investing.com/news/transcripts/earnings-call-transcript-toast-q3-2026-profit-miss-sparks-afterhours-drop-93CH-4996850)
- [E] Toast IQ Grow (SEO, reviews and offers agents) is the fastest-growing product, on track for $10 million ARR by year end. Toast says it measures sales lift against a control group but gave no lift figure — [Toast Q3 2026 call](https://www.investing.com/news/transcripts/earnings-call-transcript-toast-q3-2026-profit-miss-sparks-afterhours-drop-93CH-4996850)
- [E] Toast IQ Team is "our first step in doing the back office work." Its scheduling agent "builds a complete schedule in seconds." Results are "very early." One customer cut labor from 28% to almost 24% of sales — [Toast Q3 2026 call](https://www.investing.com/news/transcripts/earnings-call-transcript-toast-q3-2026-profit-miss-sparks-afterhours-drop-93CH-4996850)
- [S, excerpt] Toast IQ is described as answering natural-language questions and executing tasks directly in Toast, from menu changes to inventory updates. I did not confirm the approval flow for those actions — [Banking News AI](https://www.bankingnewsai.com/fintech/toast), [Seeking Alpha](https://seekingalpha.com/article/4929553-toast-the-restaurant-disruptor-faces-its-next-test)
- **Correction to a common misreading.** The "41% fewer overtime hours" figure is for the older Scheduling Pro product, not the AI agent, and compares users with non-users — [Toast Q3 2026 call](https://www.investing.com/news/transcripts/earnings-call-transcript-toast-q3-2026-profit-miss-sparks-afterhours-drop-93CH-4996850), [Brian Tries AI roundup](https://briantriesai.com/ai-in-restaurants/)
- [S] Scheduling, SEO and Offers agents are labelled beta; Menu, Answering and Configurable agents are early access — [Brian Tries AI roundup, Oct 31 2026](https://briantriesai.com/ai-in-restaurants/)

**PAR Coach AI and PAR Intelligence**
- [V] Coach AI launched September 2025 as an enhancement to PAR's Coach module and cannot be bought separately — [PAR press release](https://www.businesswire.com/news/home/20250909228426/en/PAR-Technology-Debuts-Coach-AI-as-the-First-Product-in-its-New-PAR-AI-Intelligence-Suite), [Food On Demand](https://foodondemand.com/09172025/par-technology-debuts-coach-ai-assistant/)
- [V] PAR Intelligence (April 2026) adds Insights, Offers and Developer Assist agents for multi-unit operators, positioned around the 3.6x profitability gap PAR claims between an operator's best and worst stores. PAR says it "goes further — it executes," but the coverage describes no approval workflow and names no customers or outcomes — [Fast Casual](https://www.fastcasual.com/news/par-technology-launches-par-intelligence-ai-platform-for-multi-unit-operators/)
- [S] PAR Intelligence reads pooled data across stores and surfaces location gaps. 50,000 sites by year end is a target, not a result — [Brian Tries AI roundup](https://briantriesai.com/ai-in-restaurants/)

**Lightspeed, NCR Voyix, Clover**
- [V] Lightspeed AI launched January 2026 as a conversational layer across Retail, Restaurant and NuORDER, with a stated path toward a more autonomous agent — [Lightspeed press release](https://www.lightspeedhq.com/news/lightspeed-commerce-launches-lightspeed-ai-a-new-ai-powered-intelligence-layer-for-retail-and-hospitality/), [eCommerceNews](https://ecommercenews.co.nz/story/lightspeed-adds-ai-operational-tools-for-merchants)
- [S] Lightspeed is reactive and recommends actions; execution is not stated. NCR Voyix Insight (January 2026) offers conversational search with recommended actions and alerts for forecasting, labor and shrink — [Brian Tries AI roundup](https://briantriesai.com/ai-in-restaurants/)
- [V, excerpt] I found no general Clover assistant. The clearest launch is Clover Reserve powered by Tabit (May 2026), a fine-dining POS with AI-driven table management and pacing — [Mondo Visione](https://mondovisione.com/media-and-resources/news/fiserv-expands-clovers-restaurant-portfolio-with-new-fine-dining-solution-clov-2026512/), [Payments Dive](https://www.paymentsdive.com/news/fiserv-turns-to-ai-for-help-Clover-payments-processors-stock/804578)
- [S] The Brian Tries AI roundup contradicts itself on Clover: its summary says Clover ships a conversational or agentic layer, but its vendor entry says only "marketed as AI-driven" — [Brian Tries AI roundup](https://briantriesai.com/ai-in-restaurants/)

**Tote AI (convenience and fuel, the closest US analogue to an AI-native POS)**
- [V, excerpt] HQ Genie AI is a natural-language back-office agent that replaces menu-and-filter reporting with a prompt box and can analyze data from devices across a store or chain. A separate Genie store-associate agent gives task guidance, policy lookups and troubleshooting in the employee's preferred language — [Pulse 2.0](https://pulse2.com/tote-ai-launches-hq-genie-ai-agent/), [CStore Dive](https://www.cstoredive.com/news/loop-neighborhood-market-deploys-ai-assistant/816631/)
- [I, excerpt] Weigel's is rolling Tote's POS out to its 90 Tennessee stores. Loop's "100% first-contact resolution" is a vendor claim — [CStore Dive](https://www.cstoredive.com/news/weigels-adds-ai-native-pos-tech/828192/), [Shelby Report](https://theshelbyreport.com/2026/04/02/tote-deploys-ai-employee-agent-with-loop-neighborhood-markets)

**India: Petpooja, Restroworks, Zoho Zia and others**
- [I] Petpooja launched "Ask Me Anything" in October 2026, a dashboard assistant for plain-language questions on sales, profitability and operations ("Show me yesterday's sales by hour"). Coverage describes only reading data, and says nothing about languages, voice, WhatsApp or multi-outlet use. Petpooja cites more than one lakh outlets in India — [Free Press Journal](https://www.freepressjournal.in/focused-view/no-reports-to-learn-petpoojas-ask-me-anything-answers-restaurant-questions-in-plain-language)
- [S] Petpooja's Base plan lists an "AI agent," but a review notes the page does not say what it covers — [DineOpen](https://www.dineopen.com/blog/petpooja-review-2026)
- [V, excerpt] Sapaad launched "Ask Vantage," billed as India's first AI interactive tool for F&B, at AAHAR 2026 — [ThePrint/ANI](https://theprint.in/ani-press-releases/sapaad-launches-ask-vantage-indias-first-ai-interactive-tool-for-the-fb-sector/2881467)
- [V] Zoho launched Zia LLM, a no-code Agent Studio and an MCP server in July 2025, with action libraries from 15+ apps under permission controls and 700+ prebuilt actions. Rollout at launch was by early-access waitlist — [Zoho press release](https://www.businesswire.com/news/home/20250717118204/en/), [CX Today](https://cxtoday.com/zoho-makes-5-major-moves-to-expand-its-ai-portfolio)
- [V, excerpt] Other multi-unit launches in 2026: Deliverect AI agents (April), Fourth iQ Assistant for chains, Decision Logic's "assistant store manager." I read announcements only — [Deliverect](https://www.pulse.bot/hotels/news/deliverect-launches-ai-agents-and-smart-assistants-to-boost-restaurant-sales-and-protect-digital-rev-85844ae3-f1eb-42cc-81e3-1a9006ef495c/), [Fourth](https://briefglance.com/articles/fourth-unveils-ai-brain-to-steer-restaurant-chains-through-crisis), [Decision Logic](https://www.pulse.bot/management/news/decision-logic-launches-embedded-ai-that-acts-as-an-assistant-store-manager-for-multi-unit-restauran-183e1d50-6675-461b-b866-ae6f12ecb147/)

### Inferences

| Product | Reactive chat | Proactive | Takes actions | Cross-location | Hard usage or impact data |
|---|---|---|---|---|---|
| Shopify Sidekick and Pulse | Yes | Yes, capped at 5 cards | Yes, after approval | Not shown in sources | Growth multiples only; no base |
| Square Squaremates | Yes | Yes (Managerbot coverage) | Drafts; every write approved | Not shown in sources | None disclosed |
| Toast IQ | Yes | Partly (agents) | Yes (secondary sources), drafts schedules | Not shown in sources | About 40,000 weekly locations (May) |
| PAR Intelligence | Yes | Yes | Claims to execute; controls unclear | Yes, core pitch | Target only |
| Lightspeed AI | Yes | No evidence | Recommends | Not shown in sources | None |
| NCR Voyix Insight | Yes | Alerts | Recommends | Not shown in sources | None |
| Clover | No assistant found | n/a | n/a | n/a | None |
| Tote HQ Genie | Yes | No evidence | No evidence | Chain-wide data | Store counts only |
| Petpooja AMA | Yes | No evidence | No | Not shown in sources | None |
| Zoho Zia | Yes | Via agents | Yes (agent actions) | n/a (not POS) | None |

- Chat over one's own POS data is now table stakes, including in India (Petpooja, Sapaad). It will not differentiate ZenZoo by itself.
- Square and Shopify have converged on the same rule ZenZoo already holds: drafts are free, writes need a person. PAR's "it executes" framing is the outlier, and its controls are undocumented.
- Toast's prompt mix suggests owners use these tools for a morning summary and a sales check more than for complex analysis. That matters for cost, because those are the cheapest requests to serve.
- Toast reaching roughly one in four locations weekly, in a free or bundled product with US-operator literacy, is a realistic upper reference for early adoption. An owner assistant should not be planned around universal daily use.

### Gaps
- No source quantifies cross-location behavior for Sidekick, Squaremates, Toast IQ or Lightspeed. "Not shown in sources" is not proof of absence.
- Restroworks: I found no AI-assistant launch. Its [official company page](https://www.restroworks.com/ar/llm-info/) confirms it serves chains and franchises, nothing more. A check of its newsroom is still needed.
- I could not confirm whether Zoho's Books or Inventory actions are exposed to Zia agents or MCP, or current general availability.
- PAR Coach AI usage, Lightspeed adoption and Clover's roadmap are undisclosed.
- No independent (non-vendor) controlled study of owner-assistant impact turned up for any product.

## 2. Commerce MCP servers: what they expose and how they handle auth, read versus write, and scoping

### Takeaway
Stripe sets the standard: OAuth, least-privilege agent keys, admin controls, and server-enforced human confirmation on a per-action basis. Square's server is in beta, Razorpay's remote server deliberately omits refunds and instant settlements but still authenticates with a merchant key, and I found no first-party merchant-admin MCP from Toast, PAR, Lightspeed or any Indian POS.

### Cited Findings
- [V] **Stripe** hosts `mcp.stripe.com` with OAuth for interactive clients and "agent API keys" for autonomous ones. Consent can cover one or more accounts with different permissions per environment — [Stripe MCP docs](https://docs.stripe.com/mcp)
- [V] Stripe will reject full-access secret keys and untagged restricted keys from December 2026 — [Stripe MCP docs](https://docs.stripe.com/mcp)
- [V] Stripe exposes generic `stripe_api_search`, `stripe_api_details`, `stripe_api_read` and `stripe_api_write` tools to cover much of the API "without increasing the context window unnecessarily," plus `stripe_analytics` (preview) for metrics and natural-language SQL — [Stripe MCP docs](https://docs.stripe.com/mcp)
- [V] Actions such as refunds, `send_money` and `transfer_money` carry a "Human confirmation" badge: the agent gives the user a URL, the user approves in the Stripe Dashboard, and the approval expires after 24 hours. "Confirmation depends on the action, not only the tool name," and this is separate from the MCP client's own tool-approval setting — [Stripe MCP docs](https://docs.stripe.com/mcp)
- [V] Stripe admins can enable or disable MCP per environment, list and revoke other users' OAuth sessions, and review tool-call logs in Workbench. Stripe warns users to take care when combining its server with others "to avoid prompt injection attacks" — [Stripe MCP docs](https://docs.stripe.com/mcp)
- [V] For platform-on-behalf-of-account use, Stripe does not support OAuth; it uses a platform agent key with a `Stripe-Account` header — [Stripe MCP docs](https://docs.stripe.com/mcp)
- [V] **Square** hosts a remote server at `mcp.squareup.com/mcp` with OAuth, in beta and limited to an allowlist of clients. The local server takes an access token and has a `DISALLOW_WRITES` switch. The docs do not list tools or describe location scoping — [Square MCP docs](https://developer.squareup.com/docs/mcp)
- [S, excerpt] Square reportedly publishes 49 OAuth scopes, including `PAYMENTS_WRITE` and `BANK_ACCOUNTS_WRITE` (single comparison site) — [agentspay.ai](https://agentspay.ai/vs/payment-mcp-servers)
- [V] **Razorpay** offers about 45 tools covering payments, payment links, orders, refunds, QR codes, settlements and payouts. Its remote server leaves out `create_refund`, `close_qr_code`, `create_instant_settlement` and `create_registration_link`; the local server exposes everything. Remote auth is a Base64 `key:secret` merchant token, not OAuth. A `READ_ONLY` flag and `TOOLSETS` filter exist — [Razorpay MCP README](https://github.com/razorpay/razorpay-mcp-server)
- [V] Razorpay's tool list includes `initiate_payment`, `submit_otp` and `resend_otp` — [Razorpay MCP README](https://github.com/razorpay/razorpay-mcp-server)
- [S, excerpt] **Shopify** has several agent surfaces: Storefront MCP (per store, no auth), Customer Account MCP (OAuth 2.0 with PKCE), Checkout MCP (JWT, 24-hour TTL), with catalog and cart moved to UCP endpoints. Admin API access uses paired read and write scopes — [Your Next Store](https://yournextstore.com/blog/mcp-servers-for-ecommerce), [ChatForest](https://chatforest.com/reviews/ecommerce-shopping-mcp-servers/), [Ryze](https://www.get-ryze.ai/integrations/shopify-mcp)
- [E] Shopify's call mentions "SHOP MCP" and "web MCP" for agentic checkout without detail — [Shopify Q3 2026 call](https://www.fool.com/earnings/call-transcripts/2026/11/03/shopify-shop-q3-2026-earnings-call-transcript/)
- [I, excerpt] **Swiggy** built its own MCP server so food and grocery ordering works from ChatGPT, Claude and Gemini without its app — [YourStory](https://yourstory.com/2026/01/swiggy-lets-users-order-through-chatgpt-claude-gemini)
- [V] **Zoho** exposes action libraries from 15+ apps through its MCP server with permission controls — [Zoho press release](https://www.businesswire.com/news/home/20250717118204/en/)
- **Toast, PAR, Lightspeed, Petpooja:** the sources I read do not mention an MCP server for any of them — [Toast Q3 2026 call](https://www.investing.com/news/transcripts/earnings-call-transcript-toast-q3-2026-profit-miss-sparks-afterhours-drop-93CH-4996850), [Brian Tries AI roundup](https://briantriesai.com/ai-in-restaurants/)

### Inferences
- Stripe's split is the one to copy: the client's approval prompt is a convenience, and the server's confirmation on its own surface is the real control.
- Razorpay's choice to remove refunds from the remote server shows that the safest way to handle a dangerous action in early MCP is not to expose it remotely at all.
- A chain owner connecting one AI client to one server across all stores appears to be open territory among restaurant POS vendors. This is based on absence from the sources read, so verify before claiming it publicly.
- Exposing OTP entry to a model, as Razorpay's tool list does, is the wrong pattern for ZenZoo. Anything that authorizes a transaction belongs outside the model's reach.

### Gaps
- Shopify's first-party docs for merchant-side admin MCP were not opened; the Shopify details above come from aggregators.
- I could not confirm whether any Toast developer MCP exists.
- Square's remote server tool list and location scoping are undocumented on the page read.

## 3. Safety patterns for write-capable agents, the MCP spec, and OWASP

### Takeaway
The current MCP spec (2026-07-28) gives ZenZoo the pieces it needs: audience-bound tokens, scope step-up and URL-mode elicitation. It does not make a client's "accept" trustworthy proof of human approval. For money, approval must happen on a ZenZoo-owned surface, must bind to the exact operation shown, and must be enforced on the server.

### Cited Findings

**MCP authorization, 2026-07-28 revision**
- [I] Clients MUST send RFC 8707 `resource` in authorization and token requests. Servers MUST validate that tokens were issued for them as the audience and MUST NOT accept or transit other tokens — [MCP Authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization)
- [I] Servers MUST implement RFC 9728 protected-resource metadata. Servers SHOULD include a `scope` in `WWW-Authenticate`, and `scopes_supported` is meant to be the minimal set for basic functionality, with more requested through step-up — [MCP Authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization)
- [I] For runtime scope gaps, servers SHOULD return 403 with `error="insufficient_scope"` and include all scopes needed for the operation in a single challenge — [MCP Authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization)
- [I] Client ID Metadata Documents are now the SHOULD; Dynamic Client Registration is deprecated but still works. Authorization servers SHOULD send `iss` (RFC 9207) and a future revision is expected to make it MUST — [MCP changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog), [MCP Authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization)
- [I] The revision removes protocol sessions and the `initialize` handshake, requires servers to implement `server/discover`, and requires `Mcp-Method` and `Mcp-Name` headers so gateways can route and authorize without parsing bodies — [MCP changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog), [MCP blog](https://blog.modelcontextprotocol.io/posts/2026-07-28/)
- [I] Servers SHOULD return tools in deterministic order to help prompt caching, and list results carry `ttlMs` and `cacheScope` — [MCP changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog)
- [I] SSE resumability is gone: a broken stream loses the in-flight request and clients MUST re-issue it with a new request ID — [MCP changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog)

**Elicitation and human confirmation**
- [I] Elicitation now runs through Multi Round-Trip Requests: the server returns `input_required`, and the client retries the original call with the answers — [MCP changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog)
- [I] Form mode is limited to flat objects of primitive fields. Servers MUST NOT use it for passwords, API keys, tokens or payment credentials; those MUST use URL mode — [MCP Elicitation](https://modelcontextprotocol.io/specification/2026-07-28/client/elicitation)
- [I] For URL mode, `accept` means the user consented to open the link, not that the interaction finished; the server works out the outcome itself. The server MUST verify the identity of whoever opens the URL, MUST NOT send pre-authenticated URLs, and MUST NOT put personal data in them — [MCP Elicitation](https://modelcontextprotocol.io/specification/2026-07-28/client/elicitation)
- [I] Servers MUST bind elicitation requests to the client and user identity and MUST NOT rely on client-provided identity. Clients only SHOULD implement user approval controls — [MCP Elicitation](https://modelcontextprotocol.io/specification/2026-07-28/client/elicitation)

**What real systems do**
- [V] Stripe: server-enforced per-action confirmation in its own Dashboard, with expiry — [Stripe MCP docs](https://docs.stripe.com/mcp)
- [I] Block: "any write action is prompted to the user to approve," with a visual representation of the change — [VentureBeat](https://venturebeat.com/data/block-introduces-managerbot-a-proactive-square-ai-agent-and-the-clearest)
- [V, excerpt] Shopify: review before changes are applied to the live store — [Shopify Help: Pulse](https://help.shopify.com/en/manual/ai-powered-tools/sidekick/pulse)

**Attacks on the approval step and on tools**
- [I] "Loopjacking": a person approves operation A and the system executes operation B, either because B was hidden in the review display or because mutable state changed after approval. Reproduced in Agno AgentOS, LangGraph Agent Server and OpenClaw. The OpenAI Agents SDK, used as a negative control, rejected the altered operation. Results do not estimate prevalence — [arXiv 2609.21081](https://arxiv.org/abs/2609.21081)
- [I] The authors' defenses: render the complete canonical form of the operation for approval and compare it exactly at the moment of use, and prevent unauthorized changes to pending state after approval — [arXiv 2609.21081](https://arxiv.org/abs/2609.21081)
- [I] Tool poisoning, meaning malicious instructions in tool metadata, is identified as the most prevalent client-side MCP vulnerability; seven major clients were compared and most had significant issues. Suggested defenses: static metadata analysis, decision-path tracking, anomaly detection and user transparency. The abstract gives no attack rates — [arXiv 2603.22489](https://arxiv.org/abs/2603.22489)

**OWASP**
- [I] OWASP published its Top 10 for Agentic Applications on December 9, 2025, with input from over 100 experts — [OWASP GenAI](https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/)
- [S] The list: ASI01 Agent Goal Hijack, ASI02 Tool Misuse, ASI03 Identity and Privilege Abuse, ASI04 Agentic Supply Chain, ASI05 Unexpected Code Execution, ASI06 Memory and Context Poisoning, ASI07 Insecure Inter-Agent Communication, ASI08 Cascading Failures, ASI09 Human-Agent Trust Exploitation, ASI10 Rogue Agents. It extends the LLM Top 10 rather than replacing it — [Giskard](https://www.giskard.ai/knowledge/owasp-top-10-for-agentic-application-2026)

**Approval as a human process**
- [I] Autonomy is framed as a graded setting, from every action awaiting approval to humans monitoring and handling exceptions — [Cloud Security Alliance](https://cloudsecurityalliance.org/blog/2026/01/28/levels-of-autonomy)
- [I] Approval requirements should be loosened based on demonstrated reliability rather than set statically — [Singapore Consensus 2026](https://arxiv.org/pdf/2608.14611)
- [S, excerpt] Users reportedly approve 93% of Claude Code permission prompts, cited as approval fatigue. Attributed to Anthropic but unverified — [NeuralTrust](https://neuraltrust.ai/blog/human-in-the-loop-ai-agents)
- [S, excerpt] A practitioner reported an approval queue that an audit found could be bypassed. Another notes that reviewers handling 100 actions a day cannot absorb 1,000 — [My Engineering Path](https://myengineeringpath.dev/genai-engineer/human-in-the-loop/), [Gaper](https://gaper.io/human-in-the-loop-ai)

### Inferences
- Elicitation is not sufficient for money on its own, for four reasons. Form mode cannot show a rich diff. The answer travels through the client, which ZenZoo does not control. Clients only SHOULD offer approval controls. And an owner may have other MCP servers connected beside ZenZoo, which is exactly the risk Stripe warns about.
- URL-mode elicitation pointing to a ZenZoo page is the right spec-level mechanism, and a plain link in the tool result is the fallback for any client that lacks it. Stripe's flow shows the link approach works in production.
- Since clients may re-issue requests and MRTR is retry-based, every write path must be idempotent, keyed on a server-minted proposal ID.
- The most realistic injection path in a POS is ordinary data fields: an item name, supplier note or customer note containing instructions. Those fields reach the model through read tools, so they should be labeled as untrusted content and never allowed to change an approval display without escaping.
- Approval fatigue means that asking owners to confirm trivial things weakens the control on the important ones. Fewer, clearer, batched approvals are a safety feature.

### Gaps
- **Search budget ended before these ran.** Which MCP clients (Claude, ChatGPT and others) actually support elicitation, URL mode or MCP Apps today is unverified. Treat client support as unknown and design a fallback.
- Tool annotations such as `readOnlyHint` and `destructiveHint`, and connector-directory rules on them, were not verified in this revision.
- I read the OWASP landing page only; the list above comes from a secondary source, and I did not review OWASP's mitigation text or the LLM Top 10 directly.
- Enterprise-Managed Authorization is named as an extension, but I found no technical detail.

## 4. Multi-location access and reliable cross-store answers

### Takeaway
Benchmarks show that free-form text-to-SQL degrades sharply on realistic schemas, so cross-store money questions should be answered by a governed set of metric definitions compiled to SQL, not by model-written queries or by the model adding up numbers. ZenZoo's store-access model is already sound, but its MCP tools are single-store, which forces the model to do the arithmetic.

### Cited Findings
- [I] A code-agent framework built on o1-preview solved about 21.3% of Spider 2.0's enterprise tasks, versus 91.2% on Spider 1.0 and 73.0% on BIRD. Spider 2.0 uses 632 real-world tasks needing project codebases and external knowledge — [Spider 2.0 paper](https://www.arxiv.org/pdf/2411.07763)
- [S, excerpt, conflict] 2026 leaderboard figures are inconsistent across blogs: BIRD top systems around 75-82% (one cites 81.67% versus a 92.96% human baseline); GPT-4o at 6-10% on Spider 2.0; raw models at 10-21%; agent scaffolds self-reporting 70-96%. Treat these as rough ranges — [Datost](https://datost.com/blog/text-to-sql-accuracy-benchmarks), [Onvo](https://www.onvo.ai/blog/text-to-sql-accuracy-in-2026-the-performance-cliff-nobody-mentions), [Promethium](https://promethium.ai/guides/enterprise-text-to-sql-accuracy-benchmarks-2/), [Colrows](https://colrows.com/blogs/text-to-sql-benchmark/)
- [S, excerpt] Claims of 90%+ accuracy with a semantic layer, and 98-100% in an 11-question dbt test, come from vendors selling such layers and are not independent — [Particula](https://particula.tech/blog/text-to-sql-accuracy-benchmarks-semantic-layer), [Kaelio](https://www.kaelio.com/blog/what-is-text-to-sql-accuracy-limitations-context-layers)
- [V] Stripe offers natural-language SQL in preview and also lists a "Create a Metric Query Result" endpoint in private preview, which suggests a move toward governed metrics — [Stripe MCP docs](https://docs.stripe.com/mcp)
- [V, excerpt] Sidekick inherits the logged-in user's permissions — [Shopify Enterprise blog](https://www.shopify.com/enterprise/blog/sidekick-ai-enterprise)
- [V] Stripe's OAuth consent lets a user grant one or more accounts, and session management is scoped to the account or organization being viewed — [Stripe MCP docs](https://docs.stripe.com/mcp)
- [E] Square plans bespoke apps tied to its data and "staff permissions" — [Block Q3 2026 letter](https://www.sec.gov/Archives/edgar/data/0001512673/000162828026069513/q32026shareholderletter.htm)

**ZenZoo today (code)**
- Store access is `membership_store_access`: no rows means all stores in the tenant, and any rows narrow access to exactly those stores. It is re-checked per request — `server/api/src/shared/storeAccess.ts`
- An MCP token resolves only to `user_id` and `tenant_id`. There is no token-level store narrowing or scope, so a token carries the person's full reach — `server/api/src/mcp/server.ts`, `server/api/src/oauth/metadata.ts`
- `getDashboard` and `listSales` each require one `storeId` (a `storeId` string field appears in 21 read-capability files, though not all of those are necessarily inputs). An "all stores" total through these tools therefore needs one call per store and the model adds the results — `server/api/src/capabilities/reads/getDashboard.ts`, `server/api/src/capabilities/reads/listSales.ts`
- `getDashboard` takes an optional `timeZone` that defaults to UTC — `server/api/src/capabilities/reads/getDashboard.ts`
- The registry has 40 read capabilities and defines `CapabilityArea` to offer only the areas a caller needs, but `offeredReads()` ignores it and offers everything that has a description and input — `server/api/src/capabilities/registry.ts`, `server/api/src/mcp/server.ts`
- Requirements state that numbers come only from generated queries over the ledger (F-19), and that every claim must expand to the underlying transactions (F-20) — `docs/requirements.md`

### Inferences
- The single-store tool shape conflicts with F-19 in practice. When a model adds ten store totals, the number comes from the model. This should be fixed before the multi-store console launches. It is the most important concrete finding in this document.
- Read "generated queries" in F-19 as "compiled from a versioned metric definition," not "written by the model." The model chooses metric, stores, period and grouping; the server produces the SQL. Reserve model-authored SQL, if used at all, for clearly labeled exploratory questions that never feed a money decision.
- A cross-store answer needs handling that a single-store one does not. Each of these is a likely source of wrong answers:
  - Each store's own time zone and business day. The UTC default is a hazard.
  - Net versus gross, and tax-inclusive versus exclusive.
  - Refunds and voids posted in a later period than the sale.
  - Stock transfers, which must not count as sales or purchases.
  - Stores opened or closed mid-period, so like-for-like comparison needs a defined rule.
  - Sync lag from offline-first stores, so each result should state how fresh each store's data is, and a total should say when a store is missing.
- Scope should be the intersection of three things, computed on every call: what the person can access, what they granted this connection at consent, and what the tool requires.

### Gaps
- **Search budget ended before these ran.** BEAVER and independent studies of BIRD's label errors were not verified against primary sources, and dbt's semantic-layer benchmark was not opened.
- I did not find a published accuracy benchmark specific to retail or restaurant ledgers.
- How Shopify, Square or Toast implement per-location access inside their assistants is undocumented in what I read.
- `server/api/src/oauth/connections.ts` exists, but I did not review what connection management it already provides.

## 5. Agentic operations: always-on monitoring, exceptions inboxes, playbooks, autopilot levels

### Takeaway
Commerce leaders are shipping "watch, suggest, draft, approve," and nobody in the sources has documented money-moving autonomy with evidence of safety. The most useful patterns are a small capped set of proactive items (Shopify's five cards) and using the model to author deterministic automations (Sidekick creating two-thirds of Flows).

### Cited Findings
- [V, excerpt] Pulse caps suggestions at 5 cards and turns a selected card into a to-do list — [Shopify Help: Pulse](https://help.shopify.com/en/manual/ai-powered-tools/sidekick/pulse)
- [V, excerpt] Sidekick suggestions can draw on supported third-party apps if installed and permitted — [Shopify Changelog](https://changelog.shopify.com/posts/get-sidekick-recommendations-using-supported-app-data), [Shopify blog](https://www.shopify.com/blog/sidekick-third-party-app-extensions)
- [E] Sidekick created about two-thirds of Shopify Flows in Q3 — [Shopify Q3 2026 call](https://www.fool.com/earnings/call-transcripts/2026/11/03/shopify-shop-q3-2026-earnings-call-transcript/)
- [I] Managerbot alerts sellers before items run out, using sales velocity plus weather and events, and acts only with approval — [VentureBeat](https://venturebeat.com/data/block-introduces-managerbot-a-proactive-square-ai-agent-and-the-clearest)
- [E] Square's procurement agents that order from suppliers are planned, not shipped; Squaremates prepares purchase orders today — [Block Q3 2026 letter](https://www.sec.gov/Archives/edgar/data/0001512673/000162828026069513/q32026shareholderletter.htm)
- [E] Toast Team drafts complete schedules and is expected to add inventory management and bookkeeping — [Toast Q3 2026 call](https://www.investing.com/news/transcripts/earnings-call-transcript-toast-q3-2026-profit-miss-sparks-afterhours-drop-93CH-4996850)
- [V] PAR Insights identifies performance gaps between stores, aiming to scale what the best stores do — [Fast Casual](https://www.fastcasual.com/news/par-technology-launches-par-intelligence-ai-platform-for-multi-unit-operators/)
- [S] NCR Voyix Insight provides alerts on forecasting, labor and shrink — [Brian Tries AI roundup](https://briantriesai.com/ai-in-restaurants/)
- [I] A proposed taxonomy runs from assisted (every action awaits approval) to high autonomy (humans monitor and handle exceptions) — [Cloud Security Alliance](https://cloudsecurityalliance.org/blog/2026/01/28/levels-of-autonomy)
- [S, excerpt] Common guidance: automate high-confidence, reversible, low-stakes actions and queue uncertain, irreversible or high-risk ones — [Mobisoft](https://mobisoftinfotech.com/resources/blog/human-in-the-loop-ai-agent-governance), [Gaper](https://gaper.io/human-in-the-loop-ai)

### Inferences
- A workable autopilot ladder for ZenZoo:

| Level | Behavior | Example | Allowed for money? |
|---|---|---|---|
| L0 Answer | Responds when asked | "Sales by store last week" | Read only |
| L1 Alert | Detects and notifies | "Store 4 voids 3x normal" | Read only |
| L2 Draft | Prepares an action and waits | Drafts a transfer for a stockout | Yes, with approval |
| L3 Act with undo | Executes a reversible action, then reports | Marks an item unavailable at zero stock | No |
| L4 Autonomous | Acts within a policy, reviewed later | None proposed | No, by rule |

- Detection should be deterministic: SQL rules and simple statistics over the ledger, with the model only writing the explanation. This costs far less and every alert can be traced, in line with F-19 and F-20.
- The Sidekick and Flows figure points to a pattern suited to ZenZoo: the model helps the owner author a rule once ("if a top seller will run out within two days, draft a transfer"), a person reviews it, and the rule then runs without a model. This avoids repeated inference cost and keeps behavior predictable.
- Exceptions need ranking and a hard cap, in the spirit of Pulse's five cards. A chain owner with 20 stores cannot act on 60 alerts. Rank by estimated rupee impact and group by cause across stores.

### Gaps
- **Search budget ended before this ran.** The cross-industry comparison was not completed (for example, Ramp's finance agents with spend limits, and specialist restaurant tools such as Fourth iQ and Decision Logic beyond announcements). I cannot name a proven best-in-class exceptions inbox from evidence.
- No source reports false-alert rates, owner response rates or the value of acted-on suggestions for any proactive commerce product.

## 6. Beyond MCP: voice in Indian languages, WhatsApp, daily audio briefing

### Takeaway
There is a clear signal of demand for daily briefings, and a plausible but unproven case for WhatsApp and voice in Indian languages. Evidence specific to owners is close to nil, so these should be run as measured experiments, with the WhatsApp brief first.

### Cited Findings
- [I] The most representative Toast IQ prompt asks for a short daily briefing — [Food On Demand](https://foodondemand.com/06102026/margin-protection-emerges-as-top-use-case-for-toast-iq/)
- [I] Meta's WhatsApp Business API terms bar AI model providers from distributing general-purpose assistants, effective January 15, 2026 — [TechCrunch](https://techcrunch.com/2025/10/18/whatssapp-changes-its-terms-to-bar-general-purpose-chatbots-from-its-platform/)
- [S, excerpt] Business-specific bots tied to operations remain allowed if they use the official API, respect opt-in and can hand off to a person — [LearnMind](https://www.learnmind.ai/blog-post/whatsapp-business-ai-chatbot-2026-policy-guide), [2Factor India guide](https://2factor.in/v3/lp/blogs/WhatsApp-Business-API-rules-in-India-%282026-updated%29.html)
- [S, excerpt] Hindi-English code-switching is treated as baseline, and Indian voice vendors claim 8-11+ languages with mid-call switching. These are marketing claims about enterprise calling agents, not owner tools — [MyOperator](https://myoperator.com/blog/top-10-voice-ai-agents-india-2026), [Ringg](https://www.ringg.ai/blog/best-voice-ai-agents-for-indian-languages)
- [V, excerpt] Tote's staff agent answers in the employee's preferred language — [CStore Dive](https://www.cstoredive.com/news/loop-neighborhood-market-deploys-ai-assistant/816631/)
- [E] Square Kiosk is voice-enabled for customers, and early multi-unit response is "strong" — [Block Q3 2026 letter](https://www.sec.gov/Archives/edgar/data/0001512673/000162828026069513/q32026shareholderletter.htm)
- [V] Gemini TTS is priced at $6.00 per million audio tokens on 3.8 Flash-Lite TTS and $9.00 on 3.8 Flash TTS, with the latter doubling on January 1, 2027 — [Google pricing](https://aistudio.google.com/docs/pricing)

### Inferences
- A ZenZoo owner bot is plausibly a business-specific service and not a general-purpose assistant, since it answers a customer's questions about their own ZenZoo data. Keep it scoped to that purpose, refuse off-topic chat, and have the actual terms reviewed before launch.
- Sequence by evidence: WhatsApp text brief first, then a short audio version of the same brief, then two-way voice questions only if the first two show repeat use.
- WhatsApp is a poor place to confirm money, because a forwarded or shoulder-surfed message is not proof of identity. It should deep-link to an authenticated approval page.
- Audio briefing costs little. If audio is roughly 25 to 32 tokens per second (an unverified assumption, see Gaps), thirty 60-second briefs on 3.8 Flash-Lite TTS would cost about $0.27 to $0.35 per owner per month.

### Gaps
- **Search budget ended before these ran:** Paytm Soundbox and other merchant voice products, Sarvam STT and TTS pricing, and WhatsApp India per-message rates. I recall utility templates being in the low tens of paise, but this is unverified and needs Meta's rate card.
- No survey or usage study of Indian chain owners' preference for WhatsApp or voice was found.
- Gemini's audio tokens per second were not confirmed.
- Quality of speech recognition for mixed-language numbers (amounts, item names) in noisy stores is unmeasured, and it matters because a misheard number is a wrong answer.

## 7. Agentic commerce: shopping agents, ONDC, and how a chain becomes discoverable

### Takeaway
Agent-driven purchasing is growing quickly from a small base, the protocols are still shifting, and in India the live paths run through large aggregators. For ZenZoo the sensible move is low-cost readiness (clean per-store data feeds), not a dedicated agentic-checkout build yet.

### Cited Findings
- [E] AI-referred traffic to Shopify merchants rose 2.6x year over year and AI-attributed orders 3.3x in Q3, with volume "still small." Q3 was the first time shoppers experimented with delegated purchasing through personal agents — [Shopify Q3 2026 call](https://www.fool.com/earnings/call-transcripts/2026/11/03/shopify-shop-q3-2026-earnings-call-transcript/)
- [E] AI channels reportedly send shoppers to product pages at 3x the rate of organic search, those shoppers convert 64% more often, and catalog-powered searches convert 2x general AI search. About three-quarters of AI-attributed purchases came from outside the top 100 categories — [Shopify Q3 2026 call](https://www.fool.com/earnings/call-transcripts/2026/11/03/shopify-shop-q3-2026-earnings-call-transcript/)
- [V] OpenAI launched Instant Checkout on the Agentic Commerce Protocol in September 2025 — [OpenAI](https://openai.com/index/buy-it-in-chatgpt/)
- [S, excerpt, conflict] Later sources say Instant Checkout was scaled back or retired around March 2026, with ACP now mainly feeding product listings, while a February 2026 guide still treats it as live — [Opascope](https://opascope.com/insights/ai-shopping-assistant-guide-2026-agentic-commerce-protocols/), [Thomas Wiegold](https://thomas-wiegold.com/blog/agentic-commerce-ucp/), [Ekamoira](https://www.ekamoira.com/blog/chatgpt-instant-checkout-agentic-commerce-protocol-2026)
- [V] Google and Shopify co-developed the Universal Commerce Protocol, covering discovery, checkout and post-purchase — [Google](https://blog.google/products/ads-commerce/agentic-commerce-ai-tools-protocol-retailers-platforms/), [Shopify Q3 2026 call](https://www.fool.com/earnings/call-transcripts/2026/11/03/shopify-shop-q3-2026-earnings-call-transcript/)
- [S, excerpt] A small independent check found 9 of 14 stores serving UCP and none of the 13 that answered serving ACP — [Thomas Wiegold](https://thomas-wiegold.com/blog/agentic-commerce-ucp/)
- [V] Razorpay and NPCI announced UPI payments inside Claude on February 20, 2026, with Zomato, Swiggy and Zepto, in a closed pilot. It uses UPI Reserve Pay: a one-time authorization with per-merchant limits, after which the agent transacts without repeated PIN or OTP — [Razorpay](https://razorpay.com/blog/agentic-payments-and-npci/)
- [S, excerpt] An earlier OpenAI, Razorpay and NPCI UPI pilot ran in October 2025, and Bigbasket reportedly enabled UPI ordering in ChatGPT — [Stellagent](https://stellagent.ai/insights/india-agentic-commerce-fintech-payment)
- [S, excerpt] NPCI is reportedly building a Unified Agent Protocol to register and authorize agents, and as of August 2026 neither NPCI nor RBI had published a framework; liability for agent payments is unsettled — [Stellagent](https://stellagent.ai/insights/india-npci-unified-agent-protocol-upi), [Abstraxn](https://abstraxn.com/blogs/india-agent-trust-layer-upi-mandate-gap), [Rotavision](https://www.rotavision.com/blog/agentic-payments-upi-ap2-accountability/)

### Inferences
- UPI Reserve Pay's per-merchant limits and revocable consent are a useful model for how a future ZenZoo owner spend limit could work, and a precedent Indian owners may come to recognize.
- For an Indian restaurant chain, consumer agents will reach it mainly through Swiggy and Zomato for now. Direct agent-ordering from a chain's own endpoint has limited near-term value.
- The inexpensive preparation is the same work the multi-store console needs anyway: accurate per-store hours, menu, price and availability in structured form, exposable later through whichever protocol wins.

### Gaps
- **Search budget ended before this ran.** ONDC's 2026 volumes and agent-related plans are unresearched.
- Claims that UCP lets local POS systems broadcast nearby availability appeared only in commentary and were not confirmed in a primary doc.
- Shopify's percentages have no published denominators.
- The status of ChatGPT checkout as of November 2026 is unconfirmed.
- I found no evidence on agent discoverability for local chains specifically.

## 8. Cost per store per month at reasonable volume with tiered routing

### Takeaway
Under my assumptions the assistant costs about ₹22 to ₹160 per store per month at 30 to 120 questions on Flash-Lite-led routing if cross-store numbers come from one metric tool (₹84 to ₹264 on Haiku + Sonnet), and nearly double that if the model loops through single-store tools. Against a ₹300-800 per month price point, the assistant only fits with a metered allowance, and the deciding factor is how many questions reach the expensive tier, not the price of the cheap one.

### Cited Findings
- [V] Claude Haiku 4.5: $1 input, $1.25 5-minute cache write, $0.10 cache hit, $5 output per million tokens. Claude Sonnet 5.5: $2 input, $2.50 cache write, $0.10 cache hit, $10 output. Batch is 50% off. Claude 4.7 and later use a tokenizer producing about 30% more tokens for the same text — [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- [V] Gemini 3.1 Flash-Lite: $0.25 input, $0.025 cached, $1.50 output. Gemini 3.5 Flash-Lite: $0.30, $0.03, $2.50. Gemini 3.8 Flash: $0.75, $0.075, $3.75 through December 31, 2026, doubling to $1.50, $0.15, $7.50 on January 1, 2027. Batch is 50% off — [Google pricing](https://aistudio.google.com/docs/pricing)
- [E] From Q2 to Q3 2026 Shopify's Sidekick conversations rose 14% while cost per conversation fell 28% and total Sidekick cost fell 18%, credited to model selection, distillation and caching. AI spend on Sidekick was the main cause of year-over-year pressure on Subscription Solutions gross margin (79%) — [Shopify Q3 2026 call](https://www.fool.com/earnings/call-transcripts/2026/11/03/shopify-shop-q3-2026-earnings-call-transcript/)
- ZenZoo's requirements set ₹300-800 per month as the realistic ceiling for a solo merchant and require a per-tenant budget (N-16) and tiered routing (N-17) — `docs/requirements.md`

### Inferences

**Assumptions (mine, not measured).** ₹90 per USD. 20% buffer for retries. 5,000-token cached prefix with first-call cache write per conversation. Router on Gemini 3.1 Flash-Lite. Simple question: 2 model calls, about 2,000 fresh input tokens and 320 output. Deep question: 4 calls with about 15,000 fresh input tokens and 1,300 output. Action draft: 3 calls. Background: one daily brief per store plus three exception write-ups per day, all batched. Excludes database cost, voice and WhatsApp fees. Gemini cache storage fees are excluded. Sonnet 5.5 tokens are inflated by 30%.

**Agent-loop shape** (70% simple, 25% multi-call cross-store, 5% action draft). ₹ per store per month:

| Routing | 30 questions | 120 questions | 400 questions |
|---|---|---|---|
| Sonnet 5.5 only, no batch | 256 | 650 | 1,876 |
| Haiku 4.5 + Sonnet 5.5 | 117 | 394 | 1,259 |
| Flash-Lite + Sonnet 5.5 | 80 | 299 | 983 |
| Gemini 3.8 Flash only (2026 rate) | 54 | 161 | 495 |
| Gemini 3.8 Flash only (2027 rate) | 108 | 322 | 990 |

**Metric-tool shape** (85% simple including cross-store through one tool, 10% deep, 5% action draft). ₹ per store per month:

| Routing | 30 questions | 120 questions | 400 questions | ₹50 per store buys about |
|---|---|---|---|---|
| Haiku 4.5 + Sonnet 5.5 | 84 | 264 | 825 | 13 questions |
| Flash-Lite + Sonnet 5.5 | 44 | 158 | 513 | 34 questions |
| Flash-Lite + 3.8 Flash (2027 rate) | 31 | 104 | 332 | 54 questions |
| Flash-Lite + 3.8 Flash (2026 rate) | 22 | 69 | 215 | 84 questions |

Background work alone (daily brief and exception write-ups, batched) is about ₹6 per store per month on Flash-Lite or ₹24 on Haiku.

- The expensive tier accounts for about 93% of chat spend in the Flash-Lite + Sonnet agent-loop case. Reducing what reaches it matters far more than shaving the router.
- The daily brief and exceptions are nearly free, which argues for making them the always-included core and metering open-ended chat.
- Chains dilute the per-store figure. A 10-store chain whose owner and managers ask 300 questions a month is 30 per store, about ₹44 per store on Flash-Lite + Sonnet, or about 6-15% of a ₹300-800 per-store fee (assuming per-store pricing).
- A heavy single-store user could spend ₹500+ on chat alone, so a hard per-tenant cap (N-16) is required, not optional.
- Questions asked through an owner's own connected Claude or ChatGPT consume the owner's AI plan, not ZenZoo's inference budget, leaving only database cost. MCP is therefore the economically safest channel for power users, and rate limiting (commit c443333) remains important.
- Scheduled price changes (Gemini 3.8 Flash doubling) mean routing must be configuration, not code.

### Gaps
- Token shapes are estimates. Real numbers require instrumenting a prototype.
- Question volume per store is my assumption; no vendor publishes questions per location.
- The ₹90 exchange rate is assumed, not sourced.
- Model quality on these tiers for Hindi and mixed-language queries was not evaluated.
- The requirements give a price ceiling but I found no specific AI rupee budget per tenant in the lines reviewed.
- OpenAI model pricing was not collected.

## Recommended owner-AI design for ZenZoo

### Takeaway
Build one action pipeline for every channel, in which the agent can read everything the person may read and can propose anything, but cannot execute any money-changing action. Fix cross-store numbers first by adding a governed metric tool. Then add a deterministic exceptions inbox and daily brief, and only then draft-and-approve actions on a ZenZoo-owned approval page.

### Cited Findings
- Actions are deliberately never registered with the MCP server today, and a token revoked a moment ago stops working on the next call — `server/api/src/mcp/server.ts`
- `listRoles` and `listUsers` are deliberately left out of the agent registry — `server/api/src/capabilities/registry.ts`
- Metadata currently has no `scopes_supported`, uses a Dynamic Client Registration endpoint, and advertises neither `iss` support nor Client ID Metadata Documents. The authorization endpoint checks `resource` when provided — `server/api/src/oauth/metadata.ts`, `server/api/src/oauth/authorize.ts`
- The MCP SDK dependency is `^1.32.2` — `server/api/package.json`
- Money is "always explicit": any AI inference that changes an amount a customer pays requires human confirmation regardless of confidence — `docs/requirements.md`
- Precedents for this design: per-action server-side confirmation with 24-hour expiry ([Stripe](https://docs.stripe.com/mcp)); every write previewed and approved ([Block](https://venturebeat.com/data/block-introduces-managerbot-a-proactive-square-ai-agent-and-the-clearest)); canonical rendering and exact comparison at use ([Loopjacking paper](https://arxiv.org/abs/2609.21081)); scope step-up ([MCP Authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization)); URL-mode identity checks ([MCP Elicitation](https://modelcontextprotocol.io/specification/2026-07-28/client/elicitation)); capped proactive cards ([Shopify](https://help.shopify.com/en/manual/ai-powered-tools/sidekick/pulse)); progressive tool disclosure ([Block](https://venturebeat.com/data/block-introduces-managerbot-a-proactive-square-ai-agent-and-the-clearest))

### Inferences

#### What belongs in each tier

| Tier | Actions | Control |
|---|---|---|
| **Read-only** (all channels) | Metrics and rollups across permitted stores, store comparison, stock across stores, exceptions, daily brief, "show me the receipts" drill-down, proposal status | Permission and store checks on every call; numbers from the metric tool only |
| **Autonomous** (no approval, no money effect) | Generating briefs; detecting and ranking exceptions; creating and updating draft proposals; sending opted-in alerts to the owner; closing exceptions that resolved themselves | Rate limits, tenant budget, full log |
| **Earned autonomy** (off by default, L3, non-money, undoable, opt-in per store) | Marking an item unavailable at zero stock; creating staff tasks; snoozing repeat alerts | Promote only after a track record; one-tap undo; report afterwards |
| **Draft then confirm** | Price changes, promotions and discounts, purchase orders, stock transfers, expense entries, refunds and voids, customer credit, supplier payments, customer marketing messages, any change spanning more than one store | Proposal, then approval by an authorized person on a ZenZoo surface |
| **Never through an agent** | Changing roles or permissions; bank, payout or tax-identity details; bulk export of customer data; entering OTPs or payment credentials; altering or deleting ledger history; submitting tax filings | Not exposed in any channel |

Stock transfers change each store's inventory value, so they sit under draft-then-confirm even though no cash moves.

#### How approval should work
1. The agent calls a `propose_*` tool. The server validates, computes the full effect (per-store diff, rupee impact, policy checks), stores an immutable proposal with a hash of its canonical form and a 24-hour expiry, and returns the ID, a summary and an approval link.
2. A person opens the link on a ZenZoo surface and authenticates. The server confirms that person's permission for every affected store. On MCP, use URL-mode elicitation where the client supports it, and always include the plain link as a fallback.
3. The approval screen renders from the stored canonical record, not from anything the model wrote. Free-text fields are escaped and shown as data.
4. On approval, the server re-compares the hash, re-validates against current state (price or stock may have moved), and executes once under an idempotency key tied to the proposal.
5. There is no `execute_*` or `approve_*` tool, and no OAuth scope that grants one. The agent learns the outcome through `get_proposal`.
6. Multi-store proposals show per-store lines and can be approved per store, reporting any partial failure clearly.
7. Corrections are compensating ledger events. The preview says plainly when something cannot be undone, such as a completed refund.
8. Limits: per-approver value caps, a daily cap on approved value per tenant, a second approver above a threshold, and a tenant-wide kill switch.
9. Every step is logged: person, client, tool, arguments, proposal hash, approver, ledger event IDs. Show this in the global console. The spec's trace-context convention can carry correlation IDs.

Keep approvals few. Batch similar items and rank by rupee impact, since approval fatigue weakens the control.

#### Scoping
- Scopes: `zenzoo.read` as the minimal default, `zenzoo.propose` requested through step-up (403 `insufficient_scope`).
- At consent, the owner chooses which stores the connection covers, defaulting to what they can access. Store the grant on the token and compute effective access as person's access, intersected with the grant, intersected with tool requirement, on each call.
- Console "Connections" page: list clients, stores, scopes and last use for the whole tenant, with revoke. Let the owner disable MCP for the tenant. Stripe's admin controls are the model.

#### MCP tools to add

*Read (`zenzoo.read`)*
- `list_metrics`: approved metrics and their definitions, with version.
- `query_metric`: metric, `store_ids` or all permitted, period, comparison period, grouping. Returns a table with definition version, each store's data freshness, any missing stores, and a receipt handle.
- `explain_number`: takes a receipt handle and returns the underlying transactions (F-20).
- `rank_stores`: leaders and laggards on a metric with like-for-like handling.
- `get_stock_across_stores`: on-hand, days of cover and open transfers by store for a variant.
- `list_exceptions` and `get_exception`: ranked, deduplicated, with evidence.
- `get_daily_brief`: for a date and set of stores.

*Propose (`zenzoo.propose`)*
- `propose_stock_transfer`, `propose_purchase_order`, `propose_price_change`, `propose_promotion` first. `propose_refund` later, after the others have a track record.
- `get_proposal`, `list_proposals`, `withdraw_proposal`.
- `snooze_exception`, `resolve_exception` (non-money).

*Do not add* any generic write tool of the `stripe_api_write` kind. It suits a developer API with server-side per-action rules, but narrow typed tools are easier to review, scope and defend for a retail owner.

#### Server hardening alongside this
- Wire `CapabilityArea` into `offeredReads()` for progressive disclosure, which reduces both tokens and attack surface.
- Check whether SDK `^1.32.2` supports the 2026-07-28 revision (`server/discover`, MRTR, `resultType`, required headers), and keep older clients working.
- Add `scopes_supported`, emit `iss`, add Client ID Metadata Document support, and keep registration for older clients.
- Return tools in a fixed order and keep descriptions static and version-controlled.
- Label free-text fields in tool output as untrusted data.
- Pass each store's time zone explicitly in rollups rather than defaulting to UTC.

#### Sequence
1. **Foundation:** metric registry, `query_metric`, `explain_number`, per-connection store grants, scopes. This also fixes the F-19 conflict.
2. **Value without risk:** deterministic exceptions inbox, capped and ranked; daily brief in console and on WhatsApp.
3. **Actions:** proposals and the approval page, starting with stock transfers and purchase orders.
4. **Earned autonomy and new channels:** L3 opt-ins; rule authoring ("if this, draft that"); audio brief; two-way voice pilot if repeat use justifies it.

#### Commercial model
Include the brief and exceptions in every plan, since they cost only about ₹6 to ₹24 per store. Give a metered chat allowance of roughly ₹30-50 per store (about 20 to 80 questions on Flash-Lite-led routing), pooled across the tenant, with a hard cap. Power users can connect their own AI client through MCP at little inference cost to ZenZoo.

#### Where ZenZoo can lead safely
- **Cross-store numbers with receipts.** None of the sources describes a rollup in which each figure expands to underlying transactions. This is ZenZoo's clearest advantage, given F-19 and F-20.
- **One approval model across every channel, including third-party AI clients.** Stripe has this for payments; I found no POS vendor documenting it.
- **MCP for chain owners with store-level grants.** No restaurant POS and no Indian POS appeared with this in what I read.
- **Exceptions priced in rupees, cheaply.** Deterministic detection fits the cost ceiling in a way that an always-on model loop does not.
- **Owner channels for India.** Open and unproven. Worth testing, not assuming.

#### Measures that should gate autonomy (proposed thresholds to set with data)
Share of proposals approved without edits; undo rate; share of proposals that fail re-validation; exception precision as judged by owners; approval latency; cost per active store; share of questions reaching the expensive tier.

### Gaps
- All tiers and tool names above are my recommendations, and have not been tested with owners.
- Legal review is needed for the WhatsApp policy fit, DPDP treatment of customer data passed to third-party AI clients, and liability for agent-prepared actions.
- Client support for URL-mode elicitation needs checking before relying on it, although the plain-link fallback makes this non-blocking.
- Threshold values for approval limits and autonomy promotion need real usage data.
- The claim that no POS vendor offers these capabilities rests on the sources read and should be re-verified before any external use.
