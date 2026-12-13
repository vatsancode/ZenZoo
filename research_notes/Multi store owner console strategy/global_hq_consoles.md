# How global multi-location retail and F&B POS platforms handle the owner / HQ layer

Research date: 2026-11-09. Vendor help pages were read live on that date.

**Coverage limits (read first).** The shared web-search budget ran out partway through, so the planned searches for Reddit, G2, Capterra complaints, Clover help docs, PAR Pixel and further 2025-2026 entrants did not run. G2, Capterra, GetApp and several trade sites also returned HTTP 403 when opened. Independent complaint evidence is therefore thin, and Reddit is not represented at all. Do not read the short complaint section as "operators have few complaints".

**Evidence tags**
- [DOC] vendor help or product documentation
- [CLAIM] vendor marketing, press release or vendor-supplied case study
- [INDEP] trade press, regulator or customer-written material
- [3P] aggregator, competitor or reseller content (low reliability)
- [ALLEGED] unproven litigation allegation
- (snippet) seen only in a search-result summary; the page itself was not opened
- [STALE?] dated before 2025, so possibly out of date
- [UNDATED] no date shown on a live page

Quotes were extracted through a tool that summarises pages, so check wording against the source before publishing anything verbatim.

## Is there a concept of store / location TYPE, and what does type change?

### Takeaway
No vendor documentation reviewed shows a first-class location type (flagship, franchise, dark kitchen, kiosk, warehouse, central kitchen, pop-up) that changes product behaviour. Vendors use free-form groups, or configuration trees such as Oracle zones, and any behaviour difference comes from what is targeted at the group.

### Cited Findings
- **Toast:** A location group is "a label that bundles several locations together". Listed uses include grouping by concept type, add-on products, "close watch" reporting groups, and acting as target or owner of configuration [DOC, Sep 17 2026] — [Toast location groups](https://support.toasttab.com/en/article/location-groups)
- **Toast:** Groups may be organised by geography, franchise owner, or a shared feature "such as having a grill or a bar" [DOC, UNDATED] — [Toast restaurant groups](https://doc.toasttab.com/doc/platformguide/restaurantGroupsAndSubgroups.html)
- **Oracle Simphony:** Zones are custom hierarchies that can represent geography, brands or concepts. Enterprises with concepts such as Dine-In and Take-Out can manage the differences through zones [DOC, v19.3] — [Oracle zones](https://docs.oracle.com/en/industries/food-beverage/simphony/19.3/simcg/c_zones.htm)
- **Lightspeed Restaurant (K-Series):** Business locations are for the same concept at different sites. Different concepts should each have a separate Lightspeed business, so a mixed-concept owner is split across accounts [DOC, UNDATED] — [K-Series getting started](https://k-series-support.lightspeedhq.com/hc/articles/23973504428059)
- **Lightspeed Retail (R-Series):** Location differentiation is by pricing level. The doc's own example of resetting a level is a seasonal pop-up shop [DOC, UNDATED] — [R-Series multi-store pricing](https://retail-support.lightspeedhq.com/hc/en-us/articles/229130408-Configuring-multi-store-pricing)
- **Shopify:** A location is generically "a physical place or an app" where you sell, fulfil or stock, with no type taxonomy described [DOC] — [Shopify add locations](https://help.shopify.com/en/manual/sell-in-person/getting-started/shopify-pos-from-admin/add-locations)

### Inferences
- Type is an open product slot. Toast and Oracle prove operators need the grouping, but in both the operator has to build the meaning by hand.
- Simphony's revenue center (a sub-location level) is the closest thing to modelling kiosk versus dine-in inside one store. ZenZoo's hybrid retail and F&B store is a similar sub-store problem.

### Gaps
- Absence is only from the documents read. Square, Clover, Revel, PAR, NCR, Qu and Tote were not confirmed either way.
- Dark kitchen, central kitchen and warehouse handling were not found in any doc reviewed. Some vendors may treat them as a separate inventory or commissary product.

## How is a new location added? Time, self-serve, cloning, what is copied

### Takeaway
Self-serve varies widely. Square is self-serve with an item-library match, Simphony has the deepest clone but requires an EMC administrator, and Lightspeed K-Series and Clover route you to sales or support. No vendor publishes a time to add a location.

### Cited Findings
- **Square:** Owner or a team member with the Account & Settings permission creates locations, in the web Dashboard only. The cap is 300 locations per master account. Locations cannot be deleted, only deactivated. The form can match another location's item library [DOC] — [Square multiple locations](https://squareup.com/help/gb/en/article/5580-manage-multiple-locations-with-square)
- **Square:** A community user warns that matching "will overwrite everything you've already set up for that location, including taxes, modifiers" [INDEP, archived thread, STALE?] (snippet) — [Square Community](https://community.squareup.com/t5/Archived-Discussions-Read-Only/How-do-you-Duplicate-Inventory-to-a-second-location/m-p/90028)
- **Oracle Simphony:** Setup > Properties > Insert, then optional "Copy from source property" with Modules to Copy (or Select All Modules), Create Clone, Create RVCs, Copy IP Addresses, Distribute inherited records, and "If destination record is inherited, create override" [DOC] — [Oracle adding a property](https://docs.oracle.com/en/industries/food-beverage/simphony/simcg/t_properties_add.htm)
- **Lightspeed K-Series:** Contact your sales representative. Basic menu structure and shared and global settings copy from the first location, then keep syncing [DOC, UNDATED] — [K-Series getting started](https://k-series-support.lightspeedhq.com/hc/articles/23973504428059)
- **Toast:** Restaurants without Multilocation Management must contact Customer Care to copy menus between locations [DOC, Sep 17 2026] — [Toast MLM menus](https://support.toasttab.com/en/article/Copying-Menus-to-Other-Locations-Using-Multi-Location-Management)
- **Toast:** Adding a location to a group needs a publish through Publish Config. Removing a closed restaurant requires Customer Care [DOC] — [Toast publishing](https://doc.toasttab.com/doc/platformguide/publishingChangesForMultipleLocations.html); [Toast location groups](https://support.toasttab.com/en/article/location-groups)
- **Toast settings:** Unshared settings can be copied between locations with a settings copy feature [DOC, UNDATED] — [Toast enterprise module](https://doc.toasttab.com/doc/platformguide/sharingMenusAndOtherInformationAmongRestaurants.html)
- **Shopify:** Locations are added and activated in admin. POS Pro is not applied automatically to a location added after the trial and must be upgraded manually. Pro cannot be moved between locations without contacting Support [DOC] — [Shopify POS needs](https://help.shopify.com/en/manual/sell-in-person/getting-started/identify-your-pos-needs)
- **Clover:** Merchants needing multi-location setup help are directed to Clover support [DOC, Mar 24 2026] — [Clover Inventory FAQs](https://docs.clover.com/dev/docs/inventory-faqs)
- **Migration benchmark:** GoTab estimates 14 to 16 weeks end to end for a 20-location group moving POS one site at a time. This is migration, not adding a store [3P, vendor content] (snippet) — [GoTab](https://gotab.com/latest/multi-unit-pos-migration-plan-phased-rollout)

### Inferences
- Simphony's module-level clone checklist is the strongest functional model found. Its weakness is that it sits inside an expert admin tool.
- Square's clone is simple but appears to be all-or-nothing on the item library. A previewed, selective clone would combine the good halves of both.

### Gaps
- No vendor states elapsed time for adding a store.
- Toast's new-location workflow was not found in the docs. It is likely implementation-led, but that is unconfirmed.
- Self-serve status for Revel, PAR, NCR, Qu and Tote was not found.

## How do owner / org login, hierarchy and scoped roles work?

### Takeaway
Toast and Simphony have real multi-level trees. SMB-oriented products mostly use a flat account plus per-employee location lists. Toast's model is flexible but needs permissions at every location, which it calls a common cause of errors.

### Cited Findings
- **Toast hierarchy:** A management group represents the whole company, restaurant groups nest beneath it, and a group holds locations or further groups (Corporate > Franchise Owner > Region > Location in Toast's example) [DOC] — [Toast management group](https://doc.toasttab.com/doc/platformguide/adminManagementGroup.html) (snippet); [Toast restaurant groups](https://doc.toasttab.com/doc/platformguide/restaurantGroupsAndSubgroups.html)
- **Toast scoping:** Each menu version has a Target (who uses it) and Owner (who can edit it). Target must equal or descend from Owner. Permission 4.5 Edit Full Menu controls what appears in the pickers [DOC] — [Toast menu manager multi-location](https://doc.toasttab.com/doc/platformguide/platformMenuManagerMenuAndMultiLocationRestaurants.html)
- **Toast friction:** Publishing needs 4.5 and 6.4 at every location, and "mismatched permissions across locations are a common cause of errors" (paraphrased from the page) [DOC, Sep 15 2026] — [Toast Global Publishing](https://support.toasttab.com/article/Global-Publishing-Experience-in-Toast-Back-End)
- **Toast switching:** "Publish Now" only publishes the session restaurant, the location you are logged into, and is discouraged for multi-location use [DOC] — [Toast publishing](https://doc.toasttab.com/doc/platformguide/publishingChangesForMultipleLocations.html)
- **Oracle Simphony:** Enterprise > Zones > Property > Revenue Center. A property or revenue center can belong to multiple zones, and sub-zones are unlimited [DOC] — [Oracle zones](https://docs.oracle.com/en/industries/food-beverage/simphony/19.3/simcg/c_zones.htm)
- **Square:** As of April 2026, item, menu, price override and bulk edits follow each team member's location access, set under Staff > Team members. Square's example of the earlier problem is a high-street café manager "unintentionally changing it at your airport location too" [DOC, Apr 23 2026, UK release notes] — [Square release notes](https://squareup.com/gb/en/release-notes/release-notes-april-23rd)
- **Lightspeed K-Series:** POS and Back Office users are shared, but default to the location where they were created. Location switching is a dropdown in Back Office [DOC, UNDATED] — [K-Series getting started](https://k-series-support.lightspeedhq.com/hc/articles/23973504428059)
- **Lightspeed R-Series:** New employees get all locations by default. Access is then trimmed per employee. Admins can view and change all stores [DOC, UNDATED] — [R-Series roles](https://retail-support.lightspeedhq.com/hc/en-us/articles/229129608-Configuring-employee-roles)
- **Shopify:** Staff permissions and management require POS Pro. Only the account owner can choose POS subscriptions by location [DOC] — [Shopify POS needs](https://help.shopify.com/en/manual/sell-in-person/getting-started/identify-your-pos-needs); [Shopify add locations](https://help.shopify.com/en/manual/sell-in-person/getting-started/shopify-pos-from-admin/add-locations)
- **Clover:** Merchant-services providers on Clover's feature forum asked for super-admin access beyond the owner. This is a request, not a shipped feature [INDEP] (snippet; page returned 404 when opened) — [Clover UserVoice](https://clover.uservoice.com/forums/946357-management-functions/suggestions/43911774-full-update-to-the-multi-location-dashboard-and-su)
- **PAR Brink:** The admin portal uses a location dropdown, per one franchise system's guide [INDEP, UNDATED] — [A&W Brink guide](https://awrestaurants.freshdesk.com/support/solutions/articles/150000169469-price-changes-in-brink)

### Inferences
- Square's April 2026 change shows that location-scoped editing was still being retrofitted into a major platform in 2026. ZenZoo should treat this as table stakes from day one.
- Few products documented here assign a role to a group of stores as a single object. R-Series scopes per employee by listing locations. Toast is the closest, and it still needs permissions present at every location.

### Gaps
- SSO and one-login-across-brands behaviour were not found for any vendor.
- Role scoping for Revel, NCR, Qu and Tote was not found.
- Shopify's location-scoped staff permissions were not confirmed.

## What does cross-store performance reporting look like?

### Takeaway
Documentation confirms consolidation exists in several products, but league tables, store comparison and alerting are barely documented. Per-location reporting remains the default description at the SMB end, and Oracle explicitly separates reporting from its zone hierarchy.

### Cited Findings
- **Toast:** "Advanced Reporting & Benchmarking (Beta)" is included in Restaurant Management Essentials and above. Analytics API is Pro and above [DOC, Oct 29 2026] — [Toast Suites](https://support.toasttab.com/en/article/Toast-Suites-Overview)
- **Toast:** AI-based Benchmarking was announced on April 11, 2024 for select users, comparing a restaurant's performance against aggregated Toast data [INDEP, STALE?] — [PYMNTS](https://pymnts.com/?p=1887197)
- **Toast:** Publishing Center history has no location dropdown, so you must log in to each location to view its history [DOC, Sep 15 2026] — [Toast Global Publishing](https://support.toasttab.com/article/Global-Publishing-Experience-in-Toast-Back-End)
- **Oracle Simphony:** Reporting and Analytics is independent of zones. Transactions post to the originating location [DOC, v19.3] — [Oracle zones](https://docs.oracle.com/en/industries/food-beverage/simphony/19.3/simcg/c_zones.htm)
- **Square:** The help article describes each location having its own reporting [DOC] — [Square multiple locations](https://squareup.com/help/gb/en/article/5580-manage-multiple-locations-with-square)
- **Square:** "Live sales, shared settings, category roll-up reporting, section sales, and menu reports" are gated to Plus on the Canadian restaurant plan page [DOC] — [Square for Restaurants pricing](https://squareup.com/ca/en/point-of-sale/restaurants/pricing)
- **Lightspeed K-Series:** Each location generates its own reports, and location reports aggregate across all locations [DOC, UNDATED] — [K-Series getting started](https://k-series-support.lightspeedhq.com/hc/articles/23973504428059)
- **Lightspeed R-Series:** Managers can access reporting for their assigned store [DOC, UNDATED] — [R-Series roles](https://retail-support.lightspeedhq.com/hc/en-us/articles/229129608-Configuring-employee-roles)
- **Shopify:** Daily sales reports and in-app retail store analytics require POS Pro [DOC] — [Shopify POS needs](https://help.shopify.com/en/manual/sell-in-person/getting-started/identify-your-pos-needs)
- **Clover:** Providers requested cross-location reports on the feature forum [INDEP] (snippet) — [Clover UserVoice](https://clover.uservoice.com/forums/946357-management-functions/suggestions/43911774-full-update-to-the-multi-location-dashboard-and-su)
- **Qu:** Lists Unified Data & Reporting and "Qu Notify Mobile Insights" as modules, without detail [CLAIM] — [Qu POS](https://www.qubeyond.com/ordering/pos)
- **Tote:** Claims "real-time visibility into operations, productivity and conversions across all devices, systems and stores", plus Device Cloud malfunction alerts [CLAIM, Oct 2025] — [Tote press release](https://www.cstoredive.com/press-release/20251006-toteai-showcases-first-ai-native-point-of-sale-system-for-fuel-convenien-1/)
- **Restroworks (India):** Reviewers praise outlet-wise sales and performance reports and centralized enterprise outlet reports [INDEP] (snippet) — [Capterra Restroworks](https://www.capterra.com/p/142877/Restroworks/reviews/)

### Inferences
- If Toast's benchmarking is the same feature announced in 2024, a "Beta" label in October 2026 suggests slow maturity. The names differ, so this link is unconfirmed.
- Oracle's separation means an operator's zone tree does not automatically become its reporting tree. A single hierarchy driving both configuration and reports would be a real differentiator.

### Gaps
- League tables, store-versus-store comparison, exception alerts and mobile owner apps could not be verified for any vendor. Toast's mobile owner app was not reached.
- Vendor product pages for reporting were mostly blocked (HTTP 403).

## How does central catalogue / menu management work?

### Takeaway
Three override models dominate: per-entity versions (Toast), level-based inheritance with overrides (Simphony), and an item sharing status (Lightspeed K-Series). Rollback, scheduling depth and bulk reach are where they are weakest.

### Cited Findings

| Vendor | Mechanism and exact feature | Store-level override | Push and schedule | Tier | Source |
|---|---|---|---|---|---|
| Toast | Multilocation Management; Versions with Target and Owner | Version per location or group; each target has one version of an entity | Publish Config; change sets schedule price and visibility only | MLM: Pro and Enterprise. Scheduled publishing: Essentials and above | [MLM menus](https://support.toasttab.com/en/article/Copying-Menus-to-Other-Locations-Using-Multi-Location-Management); [Suites](https://support.toasttab.com/en/article/Toast-Suites-Overview); [Scheduling (snippet)](https://support.toasttab.com/en/article/Set-Up-Scheduled-Publishing-with-the-Menu-Manger) |
| Oracle Simphony | EMC inheritance and overrides | Lowest level wins; inherited records cannot be edited at child level | Not reviewed | Not found | [Oracle inheritance](https://docs.oracle.com/en/industries/food-beverage/simphony/simcg/c_enterprise_inheritance_overrides.htm) |
| Lightspeed K-Series | Sharing status Local, Shared, Global | Shared: price can vary by location. Global: identical everywhere | Shared menus edited only at originating location | Not found | [K-Series sharing](https://k-series-support.lightspeedhq.com/hc/articles/4755505361947) |
| Lightspeed X-Series | Price books by outlet, channel, customer group, dates | Outlet price book overrides default price | Start and end dates | Not found | [X-Series price books (snippet)](https://x-series-support.lightspeedhq.com/hc/en-us/articles/25534056400411-Running-sales-using-price-books) |
| Lightspeed R-Series | Pricing levels assigned to a location | Item price per level | Bulk change hits logged-in store only | Multi-location accounts | [R-Series pricing](https://retail-support.lightspeedhq.com/hc/en-us/articles/229130408-Configuring-multi-store-pricing); [Bulk (snippet)](https://retail-support.lightspeedhq.com/hc/en-us/articles/228840727-Making-bulk-pricing-changes) |
| Square | Item Library with location-level availability and price overrides | Overrides and availability per location | Bulk availability from list view | Not found | [Square release notes](https://squareup.com/gb/en/release-notes/release-notes-april-23rd) |
| Shopify | Retail markets with location-specific catalogs | Price per retail location, inventory unified | Not covered | POS Pro, POS 10.3+ | [Shopify changelog, Aug 19 2025](https://changelog.shopify.com/posts/retail-markets-are-now-available) |
| Clover | Merchant Dashboard shared inventory, by hand | Not documented | No single-call cross-location sync in API | Not found | [Clover FAQs](https://docs.clover.com/dev/docs/inventory-faqs) |
| PAR Brink | Settings Editor | Per-location edit in A&W's guide | Save, Notes, Publish; publish restarts POS | Quote only | [A&W Brink guide](https://awrestaurants.freshdesk.com/support/solutions/articles/150000169469-price-changes-in-brink) |
| NCR Voyix | Aloha Menu on Aloha Next | Not documented | Draft, review, schedule, publish (claimed) | Not found | [NCR product page (snippet)](https://company.ncrvoyix.com/platform/restaurant-applications/operations) |
| Qu | Unified menu engine; Dynamic Stores | Store groups, detail not available | Claimed simultaneous update | Quote only | [Qu POS](https://www.qubeyond.com/ordering/pos); [2019 launch (snippet, STALE?)](https://www.businesswire.com/news/home/20190909005591/en/) |
| Revel | Enterprise Management System | Not documented | Push to all establishments | Quote only | [Revel blog, 2016 (snippet, STALE?)](https://blog.revelsystems.com/blog/2016/11/04/enterprise-management-system-ems-manage-product) |

**Toast detail**
- Versions are recommended over copies. Copies get "(Copy)" in the title, create duplicate reporting entities, and are "shallow", so item changes affect every menu using that item [DOC, Sep 17 2026] — [Toast MLM menus](https://support.toasttab.com/en/article/Copying-Menus-to-Other-Locations-Using-Multi-Location-Management)
- There is no undo. The page says there is "not an undo or unpublish action to revert published changes" [DOC, Sep 15 2026] — [Toast Global Publishing](https://support.toasttab.com/article/Global-Publishing-Experience-in-Toast-Back-End)
- Each change entry shows previous and new configuration and who saved it, though some entries say "No details are available for this change" [DOC, Sep 15 2026] — [Toast Global Publishing](https://support.toasttab.com/article/Global-Publishing-Experience-in-Toast-Back-End)
- The enterprise module also shares void reasons, employees and job descriptions, and must be enabled by Toast support [DOC, UNDATED] — [Toast enterprise module](https://doc.toasttab.com/doc/platformguide/sharingMenusAndOtherInformationAmongRestaurants.html)
- Source conflict: the MLM article refers to the Enterprise suite, the enterprise module doc says included with Restaurant Management Pro, and the Suites table shows both Pro and Enterprise. The Suites table is the most recent.

**Oracle Simphony detail**
- Inheritance Type shows "Defined Here, No Override", "Inherited" or "Defined Here, Overriding". The current guide says EMC cannot see records below the current location [DOC] — [Oracle inheritance](https://docs.oracle.com/en/industries/food-beverage/simphony/simcg/c_enterprise_inheritance_overrides.htm)
- A version-specific guide describes an Override Indicator where a down arrow means overridden below, which conflicts with the point above and may vary by release [DOC] (snippet) — [Oracle 19.6 guide](https://docs.oracle.com/en/industries/food-beverage/simphony/19.6/simcg/F85321_08.pdf)
- Multi-zone records resolve to the closest level. Equal-distance collisions block the module from opening until resolved [DOC, v19.3] — [Oracle zones](https://docs.oracle.com/en/industries/food-beverage/simphony/19.3/simcg/c_zones.htm)

**Lightspeed detail**
- K-Series status moves only forward (Local to Shared to Global), and a change cannot be reversed [DOC, UNDATED] — [K-Series sharing](https://k-series-support.lightspeedhq.com/hc/articles/4755505361947)
- K-Series combos must keep a consistent structure across locations; items within a combo cannot be disabled per location [DOC, UNDATED] — [K-Series getting started](https://k-series-support.lightspeedhq.com/hc/articles/23973504428059)
- X-Series price books are static, so product price changes need explicit price book updates [DOC] (snippet) — [X-Series API](https://x-series-api.lightspeedhq.com/docs/pricebooks)

**Square, Shopify, Clover, PAR, NCR detail**
- Square historically turned an item off at all locations when marked unavailable at one, and staff called that expected behaviour at the time [INDEP, undated thread] (snippet) — [Square Community](https://community.squareup.com/t5/Troubleshooting/Item-Unavailability-With-Multi-Site/m-p/270842). Square's April 2026 notes add a multi-location availability modal and bulk hide [DOC] — [Square release notes](https://squareup.com/gb/en/release-notes/release-notes-april-23rd). Whether the old behaviour is fully fixed was not confirmed.
- Clover: "does not currently support syncing specific inventory items across multiple merchant locations" via one call; individual API requests are required [DOC, Mar 24 2026] — [Clover FAQs](https://docs.clover.com/dev/docs/inventory-faqs)
- Clover: A community post says the multi-location dashboard ignores category and tax-rate associations created at a single location [INDEP, undated] (snippet) — [Clover Community](https://community.clover.com/questions/41118/syncing-items-to-the-multi-location-dashboard-via.html)
- PAR Brink: A&W tells franchisees the price change process "must be repeated for each location", and that publishing restarts the POS immediately (paraphrased) [INDEP, UNDATED] — [A&W Brink guide](https://awrestaurants.freshdesk.com/support/solutions/articles/150000169469-price-changes-in-brink)
- PAR Brink: A PAR case study quotes a customer making "the changes once" and pushing them to locations and channels [CLAIM] (snippet) — [PAR case study](https://www.casestudies.com/company/par-pos/case-study/how-does-a-rapidly-growing-fast-casual-concept-leverage-point-of-sale-technology-to-optimize-the-guest-dining-experience-from-start-to-finish)
- NCR Voyix: Aloha Menu was announced in January 2026 as managing every menu across POS, mobile, kiosk, web and third-party delivery [CLAIM] (snippet) — [NCR release](https://investor.ncrvoyix.com/news-releases/news-release-details/ncr-voyix-present-icr-conference). Its docs list the United States as country availability (snippet) — [Aloha Menu docs](https://docs.ncrvoyix.com/restaurant/aloha-menu/about/overview)
- Revel: A Lunchbox integration guide refers to pushing changes from the "Master Location" assigned to a menu [3P] (snippet) — [Lunchbox](https://support.lunchbox.io/en/articles/8684490-1c-setting-up-revel-master-sync-publish-configuration-push-changes-revel)

### Inferences
- The A&W evidence and PAR's case study are not necessarily in conflict. Franchisees may edit per store while the brand pushes centrally. Brink likely has both modes, which could not be confirmed.
- No documentation reviewed describes an approval workflow on a store-proposed change, or field-level locks as a named feature. NCR's "draft, review, schedule, publish" is the closest and is a vendor claim.
- Toast's Owner and Target model is the closest analogue to "store can or cannot edit", because a store without group permission cannot edit a group-owned entity.

### Gaps
- Square's cross-location item creation and editing rules for owners were only partly documented.
- Qu's override model, Revel's current model and Tote's price book could not be confirmed. Only fuel price pushes are reported for Tote.
- Lightspeed "Locations Manager" is referenced by K-Series docs as a newer alternative, but its article was not reached — [K-Series sharing](https://k-series-support.lightspeedhq.com/hc/articles/4755505361947)
- Shopify's handling of store-level assortment was not confirmed. The changelog speaks to prices and catalogs only.

## What does multi-location pricing look like, and which HQ features are paywalled?

### Takeaway
SMB vendors charge per location with published prices. Enterprise vendors are quote-only. Toast gates its core HQ capability behind an add-on suite tier with no public price.

### Cited Findings
- **Toast:** Multilocation Management is absent from the base suite and Essentials, and present in Pro and Enterprise. Scheduled publishing starts at Essentials. No prices are listed; the page points to Toast Shop or the Subscriptions page [DOC, Oct 29 2026] — [Toast Suites](https://support.toasttab.com/en/article/Toast-Suites-Overview)
- **Toast:** The FTC complaint says subscriptions average $900 per month depending on terminals and add-ons. This is a complaint figure, not a price list, and Toast disputes the suit [ALLEGED, Oct 29 2026] — [Restaurant Dive](https://www.restaurantdive.com/news/ftc-states-sue-toast-over-fees-restaurant-dining-online-food/873286/)
- **Square for Restaurants (Canada page, currency unlabelled, likely CAD):** Free $0 with unlimited locations; Plus $60/month per location with one countertop device included and +$40/month per added device; Premium custom, requiring over $250,000 annual card sales [DOC] — [Square pricing](https://squareup.com/ca/en/point-of-sale/restaurants/pricing)
- **Square:** Subscription pricing is the same across all locations on an account [DOC] (snippet) — [Square help 6415](https://squareup.com/help/au/article/6415). Community: wanting Plus on both sites means paying for each [INDEP] (snippet) — [Square Community](https://community.squareup.com/t5/Food-Beverage/Square-Plus-quot-Locations-quot-Pricing/td-p/836210)
- **Square US price conflict:** Premium is quoted as $149 per location/month by one source, $165 by another, and $79 by a third; all third-party [3P] (snippets) — [UpMenu](https://www.upmenu.com/blog/square-pricing); [Owner.com](https://www.owner.com/blog/square-pos-system-cost); [ToolRadar](https://toolradar.com/tools/square-for-restaurants/pricing)
- **Shopify:** POS Pro is a per-location add-on, with the US price cited at $89/month per retail location [secondary] (snippet) — [Shopify blog](https://www.shopify.com/blog/pos-system-cost). Plus includes the first 20 POS Pro locations, and over 20 with Shopify Payments as primary waives Pro for the first 200 retail locations [DOC] — [Shopify POS needs](https://help.shopify.com/en/manual/sell-in-person/getting-started/identify-your-pos-needs)
- **Shopify location caps:** Starter 2; Basic, Grow and Advanced 10; Plus 200 [DOC] (snippet) — [Shopify locations](https://help.shopify.com/en/manual/fulfillment/setup/locations/setup). A community thread claims unlimited retail locations on Pro, which conflicts [INDEP] (snippet) — [Shopify Community](https://community.shopify.com/t/number-of-locations-per-pos-plan/573520)
- **Revel:** Custom pricing with no public rate card after the Shift4 redirect [3P] (snippet) — [CostBench](https://www.costbench.com/software/restaurant-pos/revel-systems/)
- **Clover:** A third-party integrator says multi-location support depends on plan and setup [3P] (snippet) — [QuickSync](https://quicksync.pro/blog/sync-and-connect-multiple-clover-accounts)

### Inferences
- Toast's structure means an owner pays per-location SaaS and then a further tier to get the HQ layer itself. A bundled HQ layer is a simple, easily communicated counter-position.
- Square's Plus gate on "shared settings" and category roll-up suggests even consolidated basics are monetised.

### Gaps
- List prices were not found for Toast suites, Lightspeed multi-location, Oracle Simphony, PAR, NCR, Qu or Tote.
- For Qu, search results included one aggregator estimate of $200 to $500+ per location/month, explicitly benchmark-derived, and a Capterra $0 listing. Neither is usable.
- For Revel, one unattributed review claimed enterprise multi-location reporting is an add-on. It could not be tied to a specific page.
- India pricing was not researched for any vendor here.

## What do multi-unit operators complain about in independent reviews?

### Takeaway
This section is incomplete because G2, Capterra and Reddit could not be read. What was reachable points to fees and contracts, support access, propagation errors between locations, and sync problems.

### Cited Findings
- **Toast (alleged):** Add-ons enrolled without consent, a multi-step cancellation across several teams, high early termination fees, and "24/7/365" support that customers reported they could not reach [ALLEGED, Oct 29 2026; Toast disagrees and says it will defend itself] — [Restaurant Dive](https://www.restaurantdive.com/news/ftc-states-sue-toast-over-fees-restaurant-dining-online-food/873286/)
- **Toast (operator):** A restaurant group with per-location price tiers said its main site's menu page showed prices based on the guest's geography, causing chargebacks when guests saw a different price at checkout. Single post, no reply seen [INDEP] (snippet) — [Toast Community](https://community.toasttab.com/t5/restaurant-operations/toast-website-view-menu-no-prices/m-p/13840)
- **Square (operator):** Marking an item unavailable at one location "turns it off at all locations" (paraphrase of the thread) [INDEP, undated] (snippet) — [Square Community](https://community.squareup.com/t5/Troubleshooting/Item-Unavailability-With-Multi-Site/m-p/270842)
- **Square (operator):** Community threads say locations cannot share an inventory pool [INDEP, archived, STALE?] (snippet) — [Square Community](https://community.squareup.com/t5/Archived-Discussions-Read-Only/How-do-you-Duplicate-Inventory-to-a-second-location/m-p/90028)
- **Clover (resellers):** Requests for inventory changes across multiple locations, cross-location reports and super-admin beyond the owner [INDEP] (snippet) — [Clover UserVoice](https://clover.uservoice.com/forums/946357-management-functions/suggestions/43911774-full-update-to-the-multi-location-dashboard-and-su)
- **PAR:** "Menu programming can be inflexible for multi-concept chains" and "Publishing changes can cause operational friction". The site is compiled with AI-assisted research and warns it may contain inaccuracies, so treat this as a weak signal [3P] — [RFP.wiki](https://www.rfp.wiki/payments-fraud/point-of-sale-pos-systems/par-pos)
- **Restroworks (India):** Reviewers cite "initial issues in integration, and syncing issues at times" and a need for offline billing when the internet is slow or unavailable [INDEP] (snippet) — [Capterra Restroworks](https://www.capterra.com/p/142877/Restroworks/reviews/)
- **Switching drivers:** Lavu names payment lock-in, support decline after onboarding, add-on fees, and AI limited to POS data. Lavu sells a competing POS [3P, Mar 2026] (snippet) — [Lavu via GlobeNewswire](https://www.globenewswire.com/news-release/2026/03/17/3257712/0/en/What-Should-Multi-Unit-Restaurant-Operators-Look-for-When-Switching-POS-Systems-Lavu-Publishes-2026-Buyer-s-Guide.html)

### Inferences
- Toast's own docs corroborate the operational side of multi-location pain: permission mismatch errors and no rollback.
- Complaints about fees and contract terms are the best-evidenced theme, largely because the FTC case is public. That reflects source availability as much as operator priorities.

### Gaps
- No Reddit (r/restaurateur, r/smallbusiness, r/KitchenConfidential) evidence was retrieved.
- No G2 or Capterra reviews were read directly for Toast, Lightspeed, Revel, PAR, Qu or Simphony. Those pages returned 403 or the searches could not run.
- No independent complaints were found for NCR, Qu, Simphony or Tote.
- Few items are specifically from multi-unit operators; the Toast Community post is the clearest case.

## Which 2025-2026 entrants are genuinely winning multi-unit operators?

### Takeaway
Tote AI is the one clear 2025-2026 entrant with named chain wins, but only in US fuel and convenience, and the evidence is signings rather than finished rollouts. The large confirmed restaurant wins in the reachable evidence went to established challengers Qu and PAR.

### Cited Findings
- **Tote AI:** Raised $22.6M in August 2025, led by Cota Capital [INDEP] (snippet) — [Retail IT Insights](https://www.retailitinsights.com/doc/tote-ai-raises-m-to-modernize-fuel-convenience-retail-experience-ai-native-point-of-sale-system-0001)
- **Huck's (135 stores):** Live at one flagship with self-checkout first, with chainwide rollout planned by end of 2026. Fuel prices can be changed centrally and pushed in real time without on-site work. The article reports no quantified results [INDEP, Mar 2026] — [Shelby Report](https://theshelbyreport.com/2026/03/10/hucks-market-becomes-first-c-store-to-deploy-ai-native-pos-chainwide)
- **Spinx (96 stores):** Go-live expected second half of 2026, full rollout targeted by spring 2027 [INDEP] — [Shelby Report](https://theshelbyreport.com/2026/03/10/hucks-market-becomes-first-c-store-to-deploy-ai-native-pos-chainwide)
- **Weigel's (90 stores):** Announced August 2026. No timeline, go-live count or results given [INDEP, relaying announcement] — [C-Store Dive](https://www.cstoredive.com/news/weigels-adds-ai-native-pos-tech/828192/)
- **Tote product:** Claims store changes "as easy as dragging and dropping", vendor-agnostic device management, and AI agents that act on issues such as restarting a pump [CLAIM, Oct 2025] — [Tote press release](https://www.cstoredive.com/press-release/20251006-toteai-showcases-first-ai-native-point-of-sale-system-for-fuel-convenien-1/)
- **Qu:** Jack in the Box completed a systemwide rollout across more than 2,100 restaurants, reported January 7, 2026 [INDEP] — [QSRweb POS news](https://www.qsrweb.com/topics/pos/news/)
- **PAR:** Papa Johns selected PAR POS and PAR OPS, reported January 13, 2026 [INDEP] — [QSRweb POS news](https://www.qsrweb.com/topics/pos/news/). On its Q3 2026 call PAR said the 3,000-plus store rollout begins at scale in Q4, and that Burger King activations passed 5,000 sites [CLAIM] (snippet; transcript returned 403) — [Benzinga](https://www.benzinga.com/news/26/11/62958927/par-technology-q3-2026-earnings-call-transcript)
- **PAR Intelligence:** An AI layer launched April 8, 2026 to automate operational tasks for multi-unit operators [CLAIM, via news aggregator] (snippet) — [Pulse](https://www.pulse.bot/ai/news/par-technology-announces-par-intelligence-7233516c-638f-47d6-bc9e-6b24b9533fce/)
- **NCR Voyix:** First Watch agreed to Aloha Next on the Voyix Commerce Platform across corporate restaurants [INDEP] (snippet) — [FSR](https://www.fsrmagazine.com/industry-news/first-watch-signs-multi-year-deal-with-ncr-voyix/)
- **Revel:** Shift4 acquired it in 2024 and planned to fold its strongest capabilities into SkyTab, renamed Shift4 Dine per a May 12, 2026 release note. Reported via a vendor-authored comparison page [3P] — [US Tech Automations](https://ustechautomations.com/resources/blog/revel-alternatives-for-multi-location-groups-2027). Revel's old blog URL now redirects to Shift4's food and beverage page (observed on fetch).
- **Qu scale claim:** Qu's page says 20 to 2,500+ locations and cites a 5-7% sales lift, unverified [CLAIM]. A search snippet of Qu's material said 20 to 200+, so the range appears to have changed or differs by page — [Qu POS](https://www.qubeyond.com/ordering/pos)

### Inferences
- Tote's pattern is worth copying more than its market: hardware-agnostic adoption, a design-partner chain, and an AI-first positioning. Huck's going live at a single flagship in 2026 is a caution about how long chain-wide proof takes.
- Revel customers could be in play during the Shift4 transition. This is likely North America only and of limited direct use for an India-first launch.

### Gaps
- The entrant search was cut short by the search budget. Other 2025-2026 entrants may exist.
- Restroworks, a New Delhi company founded in 2012, is the most relevant India competitor found, per [Capterra](https://www.capterra.com/p/142877/Restroworks/reviews/) (snippet). It is not a new entrant. Petpooja and other India POS vendors were not researched, and warrant their own pass.
- PAR Pixel could not be confirmed as a current product. The only related result was a description of PixelPoint Head Office Cloud as a web-based enterprise reporting product, and it could not be tied to a verified page.
- Tote's completed store count as of November 2026 was not found.

## Gaps ZenZoo could exploit

### Takeaway
The best-evidenced openings are behaviours vendors document as limits: no rollback, publish restarts, one-way sharing states, per-store bulk work, and reporting detached from the config hierarchy. Each item below is tied to its evidence.

### Cited Findings
1. **First-class store types that change behaviour.** Toast's type is "a label", Oracle's is a zone the operator designs, and Lightspeed K-Series pushes other concepts into a separate business — [Toast](https://support.toasttab.com/en/article/location-groups); [Oracle](https://docs.oracle.com/en/industries/food-beverage/simphony/19.3/simcg/c_zones.htm); [Lightspeed](https://k-series-support.lightspeedhq.com/hc/articles/23973504428059)
2. **One-click rollback and per-location publish history.** Toast has no undo, and its history has no location dropdown — [Toast Global Publishing](https://support.toasttab.com/article/Global-Publishing-Experience-in-Toast-Back-End)
3. **Publishing without store disruption, and full scheduling.** Brink publish restarts the POS per A&W's guide, and Toast schedules only price and visibility — [A&W](https://awrestaurants.freshdesk.com/support/solutions/articles/150000169469-price-changes-in-brink); [Toast (snippet)](https://support.toasttab.com/en/article/Set-Up-Scheduled-Publishing-with-the-Menu-Manger)
4. **Reversible, visible overrides.** K-Series sharing status cannot be reversed, shared menus are editable only at the originating location, and Simphony's current guide says EMC cannot see records below the current level — [Lightspeed](https://k-series-support.lightspeedhq.com/hc/articles/4755505361947); [Oracle](https://docs.oracle.com/en/industries/food-beverage/simphony/simcg/c_enterprise_inheritance_overrides.htm)
5. **True cross-store bulk actions.** R-Series bulk price changes affect only the logged-in store (snippet), A&W repeats each location by hand, and Clover requires per-location API calls — [Lightspeed](https://retail-support.lightspeedhq.com/hc/en-us/articles/228840727-Making-bulk-pricing-changes); [A&W](https://awrestaurants.freshdesk.com/support/solutions/articles/150000169469-price-changes-in-brink); [Clover](https://docs.clover.com/dev/docs/inventory-faqs)
6. **Selective, previewed self-serve clone.** Simphony offers module-level cloning inside an expert tool, Square's match can overwrite a location's setup, and K-Series requires a sales rep — [Oracle](https://docs.oracle.com/en/industries/food-beverage/simphony/simcg/t_properties_add.htm); [Square Community (snippet, STALE?)](https://community.squareup.com/t5/Archived-Discussions-Read-Only/How-do-you-Duplicate-Inventory-to-a-second-location/m-p/90028); [Lightspeed](https://k-series-support.lightspeedhq.com/hc/articles/23973504428059)
7. **One hierarchy for configuration, permissions and reports.** Simphony's reporting is independent of zones, and Toast needs matching permissions at every location — [Oracle](https://docs.oracle.com/en/industries/food-beverage/simphony/19.3/simcg/c_zones.htm); [Toast](https://support.toasttab.com/article/Global-Publishing-Experience-in-Toast-Back-End)
8. **HQ included and priced openly.** Toast gates MLM to Pro and above with no public price, and faces FTC allegations on fees and cancellation — [Toast Suites](https://support.toasttab.com/en/article/Toast-Suites-Overview); [Restaurant Dive](https://www.restaurantdive.com/news/ftc-states-sue-toast-over-fees-restaurant-dining-online-food/873286/)
9. **Offline-resilient sync for Indian conditions.** Restroworks reviewers cite sync issues and want offline billing (snippet). Aloha Menu docs list US availability (snippet), and Qu names USD, CAD and MXN only — [Capterra](https://www.capterra.com/p/142877/Restroworks/reviews/); [Aloha Menu](https://docs.ncrvoyix.com/restaurant/aloha-menu/about/overview); [Qu](https://www.qubeyond.com/ordering/pos)

### Inferences
- Items 2 to 5 are the strongest because they rest on vendors' own documentation of limits rather than on reviews.
- Item 1 is the most distinctive for a hybrid retail and F&B product, but it rests on absence of evidence. It should be validated with chain owners, along with whether they actually want typed behaviour.
- Item 8 is a positioning opening more than a product one. India competitors, not Toast, set the real price anchor.

### Gaps
- The list leans on North American vendors and needs an India-specific competitor pass (Petpooja, Restroworks depth, UrbanPiper and others).
- Operator-priority ranking needs the unread Reddit and G2 evidence or direct owner interviews. Sending a follow-up, or raising `CLAUDE_CODE_MAX_WEB_SEARCHES_PER_SESSION`, would allow those searches to run.
