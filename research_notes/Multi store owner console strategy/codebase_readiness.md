# ZenZoo codebase readiness: store types, adding stores, and a global owner console

Method: read-only audit of the working tree on 2026-11-09 (branch `main`, head `f811b3f`). Nothing was changed or run except read-only search. Citations are `file:line`. The longest path is abbreviated: **BASE** = `prisma/migrations/20261011000000_baseline/migration.sql`. Where something does not exist, the search that established that is stated. Caution on documents: `docs/db-design.md` is partly stale, so where it disagrees with code I report the code and flag the conflict (for example it says all quantities are INTEGER at `docs/db-design.md:984`, while `prisma/schema.prisma:97` is `Decimal(12,3)`; it says "eleven" role rows at `docs/db-design.md:460`, while there are 12 areas at `server/api/src/shared/permissionAreas.ts:8-21`).

## 1. Data ownership and the catalogue

### Takeaway
The early reading is confirmed, with one important addition: the catalogue is per store but **SKU uniqueness is tenant-wide**, so the same SKU cannot exist in two stores today. Nothing links "the same product" across stores, and `catalogue_auto_import` is a within-one-store switch that has nothing to do with sharing between stores.

### Cited Findings
**Store-scoped tables (carry `store_id`)**
- Catalogue: `categories` (`prisma/schema.prisma:18`), `sellables` (`prisma/schema.prisma:511`), `variants` (`prisma/schema.prisma:717`).
- Stock: `inventory_batches` (`prisma/schema.prisma:92`), `stock_movements` (`prisma/schema.prisma:538`).
- Buying: `purchases` (`prisma/schema.prisma:274`), `purchase_items` (`prisma/schema.prisma:199`), `purchase_payments` (`prisma/schema.prisma:769`), `purchase_returns` (`prisma/schema.prisma:251`), `purchase_return_items` (`prisma/schema.prisma:225`).
- Selling: `sales` (`prisma/schema.prisma:474`), `sale_items` (`prisma/schema.prisma:357`), `sale_item_batches` (`prisma/schema.prisma:335`), `sale_payments` (`prisma/schema.prisma:386`), `sale_returns` (`prisma/schema.prisma:442`), `sale_return_items` (`prisma/schema.prisma:415`), `receipt_counters` (`prisma/schema.prisma:814`).
- Money: `payment_accounts` (`prisma/schema.prisma:139`), `account_transfers` (`prisma/schema.prisma:745`), `account_ledger` (`prisma/schema.prisma:891`), `expenses` (`prisma/schema.prisma:843`), and `customer_credit_ledger` (`prisma/schema.prisma:40`, each entry records a store although the balance is per customer).
- Access: `membership_store_access` (`prisma/schema.prisma:123`).

**Tenant-scoped tables (`tenant_id`, no `store_id`)**
- `customers` (`prisma/schema.prisma:68-85`), `suppliers` (`prisma/schema.prisma:592-607`), `payment_methods` (`prisma/schema.prisma:165-183`), `units` (`prisma/schema.prisma:792-808`), `expense_categories` (`prisma/schema.prisma:824-835`), `expense_lines` (`prisma/schema.prisma:869-883`), `roles` (`prisma/schema.prisma:313-328`), `role_permissions` (`prisma/schema.prisma:301-310`), `tenant_memberships` (`prisma/schema.prisma:611-632`), `agent_tokens` (`prisma/schema.prisma:907-928`), `agent_connections` (`prisma/schema.prisma:942-959`), `oauth_codes` (`prisma/schema.prisma:962-979`).

**Global tables (no `tenant_id`)**
- `tenants` (`prisma/schema.prisma:635-683`), `users` with a globally unique email (`prisma/schema.prisma:687-689`), `platform_admins` (`prisma/schema.prisma:186-192`), `oauth_clients` (`prisma/schema.prisma:931-938`).

**Uniqueness boundaries that matter for multi-store**
- SKU unique per tenant: `CREATE UNIQUE INDEX idx_variants_tenant_sku_unique ... (tenant_id, sku)` (BASE:3152); the generator checks across the whole tenant (`server/api/src/capabilities/products/sku.ts:20-37`); `createProduct` reports a clash on it (`server/api/src/capabilities/actions/createProduct.ts:139-143`).
- Barcode unique per tenant: `inventory_batches_tenant_barcode_unique` (`prisma/schema.prisma:113`), and looked up as `(tenant_id, barcode)` by design (`docs/db-design.md:1287`).
- Supplier invoice reference unique per tenant among non-cancelled purchases (BASE:2851).
- Active customer phone unique per tenant (`prisma/migrations/20261014030000_customer_phone_unique/migration.sql:6`).
- Per store: receipt numbers (BASE:3005), payment account codes (`prisma/schema.prisma:158`), category names (`prisma/migrations/20261020040000_categories_name_case_insensitive/migration.sql:30-34`).

**`stores.catalogue_auto_import`**
- Column defined at `prisma/schema.prisma:568`, added at `prisma/migrations/20261014010000_catalogue_sellable/migration.sql:29` as "the per-store 'keep importing new inventory' switch" (same file, lines 1-8).
- Three uses only (repo-wide search for `catalogue_auto_import`): `createProduct` reads it and sets `is_sellable` on the new product (`server/api/src/capabilities/actions/createProduct.ts:80-84,97`); `getCatalogueSettings` reads it (`server/api/src/capabilities/reads/getCatalogueSettings.ts:27-31`); `setCatalogueAutoImport` writes it and, when turned on, marks every active product of **that same store** sellable (`server/api/src/capabilities/actions/setCatalogueAutoImport.ts:36-52`).
- "Catalogue" here means the sellable subset of one store's inventory: "Nothing is copied - the catalogue is a view over the same rows" (`server/api/src/capabilities/actions/addToCatalogue.ts:16`). Removal does not get undone by auto-import (`server/api/src/capabilities/actions/removeFromCatalogue.ts:11-15`).

**Cross-store import or copy**
- Does not exist. `addToCatalogue` and `listCatalogueCandidates` are filtered to one `store_id` (`server/api/src/capabilities/actions/addToCatalogue.ts:28-36`, `server/api/src/capabilities/reads/listCatalogueCandidates.ts:29-37`). A search of `server/api/src` for `store_id: { in`, `store_id IN`, `storeIds`, `allStores`, `acrossStores` returned zero hits.
- Explicitly out of Phase 1 scope: "catalogue sharing between stores, store-to-store transfers, `store_sellables`, `store_variants`, store-level pricing" (`docs/db-design.md:952`).

**What the schema binds a catalogue row to**
- Composite foreign keys tie the catalogue to one store: `sellables` to `categories` (`prisma/schema.prisma:520`), `variants` to `sellables` (`prisma/schema.prisma:729`), `inventory_batches` to `variants` (`prisma/schema.prisma:106`).
- A trigger keeps a sellable in its store forever: `tenant_id, store_id and kind are immutable` (BASE:986, trigger at BASE:3544).
- Variant-belongs-to-this-store triggers guard both sales and purchases (`trg_sale_items_validate_variant_store` BASE:3432; `trg_purchase_items_validate_variant` BASE:3264).
- 31 files under `server/api/src/capabilities` and `modules` touch `tx.sellables` or `tx.variants` (repo search), including the pricing path `server/api/src/capabilities/sales/pricing.ts:106-107`.

**The documents' own plan, and a conflict**
- `docs/db-design.md:3858` proposes turning `sellables.store_id` into `source_store_id`, adding `store_sellables` and `store_variants`, and relaxing the store checks and composite foreign keys.
- `docs/db-design.md:1314` describes `variants.base_price` as "the tenant-wide master/default price", which conflicts with `variants.store_id` (`prisma/schema.prisma:717,721`). The code treats it as per store.

### Inferences
- Exists today: a complete per-store catalogue and price. Must be built: every part of a tenant-level catalogue.
- Because a SKU can only exist once per tenant, a plain "copy this product to Store B" cannot keep the SKU. Relaxing that index is a prerequisite for any cross-store work (small migration, medium regression surface because SKU generation and the clash message both assume tenant scope).
- Two designs are possible. (A) The documented one, moving catalogue rows to tenant level, breaks three composite foreign keys, two triggers, the immutability rule and up to 31 query sites: **large**. (B) Keeping store rows as what is actually sold, and adding a tenant-level master that store rows link to (see section 13c): **medium to large**, but `priceSale`, stock and every trigger keep working unchanged. (B) is the minimal direction.
- Customers being tenant-wide is already right for a chain, but note the side effect that a store-restricted employee sees all-store history (section 3).

### Gaps
- Which stores' SKUs would collide in real data cannot be determined without a database; this audit was code-only.

## 2. Stores: type, creation, seeding

### Takeaway
There is no store type of any kind and no way to create a second store from any interface. The database is ready for it (grants, RLS and foreign keys), so creating a store is a small-to-medium build; the only per-store seed the app relies on today is the "Others" category, and payment accounts are a real onboarding gap.

### Cited Findings
- `stores` has `name`, `code`, `status`, `timezone`, `currency`, `catalogue_auto_import` and nothing type-like (`prisma/schema.prisma:560-570`). A repo-wide search for `store_type|storeType` returned no source hits.
- The closest product concept is a "vertical pack" (bakery, pharmacy, cafe, hardware, salon) described as data, not code branches (`docs/requirements.md:166`); nothing implements it. `sellables.kind` (`product` / `made_to_order`) is item-level (`prisma/migrations/20261014010000_catalogue_sellable/migration.sql:1-8,15-17`).
- No create-store path: no such file under `server/api/src/capabilities/actions/`; only `GET /stores` exists (`server/api/src/app.ts:338-348`); a repo search for `createStore` hits only a migration comment, "there's no createStore capability yet" (`prisma/migrations/20261013030000_default_category/migration.sql:5-7`). The settings area has no Stores page (route list under `apps/admin/app/(app)/settings/`: accounts, ai-connectors, audit-log, categories, expense-categories, layout, payment-methods, theme, transfers, units, users).
- `provision_new_account()` creates exactly one tenant, one store and one owner (`prisma/migrations/20261020050000_accounts_permission_area/migration.sql:26,72-74`); it "can only ever create a new island, never attach to an existing tenant" (`server/api/src/modules/platform/provisionTenant.ts:29-34`).
- The database is ready: `app_role` has `SELECT, INSERT, UPDATE` on `stores` (BASE:4742), the standard tenant policy applies (BASE:4495), and child tables already use composite tenant+store foreign keys (`prisma/schema.prisma:585`, `docs/db-design.md:165-167`). Store codes must be lowercase and match `^[a-z0-9-]+$` (`docs/db-design.md:153-155`).
- Per-store seeding today: the "Others" category only (`prisma/migrations/20261013030000_default_category/migration.sql:1-7`, seeded at `prisma/migrations/20261020050000_accounts_permission_area/migration.sql:76-77`).
- Tenant-wide seeds happen once, per tenant: payment methods, units, expense categories, Owner role (`prisma/migrations/20261020050000_accounts_permission_area/migration.sql:45-69,79`).
- Payment accounts are not seeded anywhere (search for `INSERT INTO ... payment_accounts` across `prisma/migrations` returned nothing), yet every till payment needs an active account in that store (`server/api/src/capabilities/sales/recordSale.ts:219-229`; `server/api/src/capabilities/reads/listTillPaymentOptions.ts:38`). Accounts are created through `POST /accounts` (`server/api/src/app.ts:806-809`).
- Receipt counters need no seed: `next_receipt_number()` upserts its row on first use (`prisma/migrations/20261015000000_sales_foundations/migration.sql:108`, called at `server/api/src/capabilities/sales/recordSale.ts:385-386`).
- A store's `status` (`prisma/schema.prisma:565`, values `active|suspended|archived` at `docs/db-design.md:156-158`) is honoured only by the store list (`server/api/src/modules/self/listMyStores.ts:33`). `assertStoreAccess` does not check it (`server/api/src/shared/storeAccess.ts:19-22`), and a search of `server/api/src` found no enforcement of `tenants.status` either.
- A new store would appear automatically for the owner, because zero `membership_store_access` rows means all stores (`server/api/src/modules/self/listMyStores.ts:25-35`, `docs/db-design.md:537`).

### Inferences
- Must be built: `store_type` column (small), a `createStore` capability that seeds "Others" and a default Cash account in one transaction plus a Settings page (small to medium), and enforcement of a non-active store at sale time (small). Store type *behaviour* (what a warehouse may do) is the real cost, not the column.
- Today a suspended store can still be sold in through the API if a client knows its id. That is harmless with one store and a real gap with many.

### Gaps
- No document defines what "store type" should mean for this product; the behaviours a type must drive need a product decision.

## 3. Auth and scope

### Takeaway
A session fixes one tenant and no store. The store is a per-request argument, checked in application code against `membership_store_access`; row-level security only knows the tenant. A one-tenant owner console is mostly an aggregation and UI job, while a login spanning several tenants is a real identity change.

### Cited Findings
**How the tenant and store are chosen**
- Sign-in looks up the user through `find_login_credentials`, which returns one row with `LIMIT 1` and no `ORDER BY` (BASE:314-323), and signs a JWT holding `{ kind, userId, tenantId }` (`server/api/src/auth/signIn.ts:44-58`, `server/api/src/auth/session.ts:5-7`). Tokens last 12 hours (`server/api/src/shared/jwt.ts:13`) in an httpOnly cookie (`server/api/src/app.ts:216-220`).
- `requireTenantUser` builds the actor from the cookie and re-checks the membership is active on each request (`server/api/src/auth/requireTenantUser.ts:21-44`).
- The session has no store. `CapabilityActor.storeId` exists as an optional field (`packages/types/src/capability.ts:30-34`) but is unused: a search for `actor.storeId` in `server/api/src` returned nothing. Each store-scoped route takes `storeId` from the query or body (for example `server/api/src/app.ts:351-356`).
- `assertStoreAccess` runs per call: "there is no CapabilityActor.storeId, so this is re-checked per request" (`server/api/src/shared/storeAccess.ts:9-15`).

**RLS and tenant context**
- `runInTenantContext` opens a transaction and sets only `app.current_tenant_id` and `app.current_user_id`, transaction-locally (`server/api/src/shared/tenantContext.ts:15-24`).
- Every policy compares only `tenant_id` to `app_current_tenant_id()` (for example BASE:4474, BASE:4481; helper at BASE:77-81). No `app.current_store_id` exists (search for `current_store`: no hits).
- `docs/db-design.md:543` calls RLS "the safety net, not the mechanism"; an unset context denies everything (`docs/db-design.md:556`).
- `tenants` has no RLS (no `ENABLE` for it in BASE:4210-4544; confirmed by `docs/db-design.md:3954`), and `app_role` may `SELECT` it (BASE:4763).

**Reading across stores in one request**
- Mechanically possible, since RLS is tenant-only. Two existing reads already cross stores on purpose: the customer statement, "A customer is known at every store and their balance is across every store" (`server/api/src/capabilities/reads/listCustomerStatement.ts:33`), and the dashboard's `toCollect` total, grouped with only `tenant_id` (`server/api/src/capabilities/reads/getDashboard.ts:284-294`).
- No capability accepts multiple stores or aggregates sales or stock across them (the search in section 1 returned zero hits).

**`membership_store_access`**
- Meaning: no rows means every store; rows narrow it (`docs/db-design.md:505`, `server/api/src/shared/storeAccess.ts:31-40`).
- Enforced only in application code, by `assertStoreAccess` (`server/api/src/shared/storeAccess.ts:17-42`) and `listMyStores` (`server/api/src/modules/self/listMyStores.ts:25-35`). 58 of the 100 capability files call `assertStoreAccess` directly (file count); `createVariant` and `createPurchaseVariant` inherit it from `server/api/src/capabilities/products/addVariant.ts:53`. By name, the rest address tenant-owned tables; I did not read all of them.
- **Nothing writes this table.** Searching `server/api/src` finds only reads (`count`, `findFirst`, `findMany`), and `apps/admin` has no reference to it. So store restriction is enforced but cannot be configured.
- No per-store role: the design "leaves room for" a `role_override` that does not exist (`docs/db-design.md:535`).

**Owner and multi-tenant**
- One Owner role per tenant (BASE:2865); its permissions cannot be lowered (BASE:1215-1236, trigger at BASE:3348). There is no owner bypass in code: the check is an ordinary role lookup (`server/api/src/auth/actor.ts:61-89`), and so a new permission area needs a row for the Owner too.
- `tenants.owner_user_id` is a required single foreign key (`prisma/migrations/20261018000000_tenant_owner_user/migration.sql:1-9,30-33`, `prisma/schema.prisma:645-646`). The owner cannot be disabled or replaced through the app (`server/api/src/capabilities/users/ownerRules.ts:25-27`).
- The schema allows one user to own or belong to many tenants: `owned_tenants` is a list (`prisma/schema.prisma:697`), and uniqueness is per `(tenant_id, user_id)` (BASE:3110). The application does not support it: login picks one membership (BASE:323); `provision_new_account` always inserts a new user, so an existing email fails ("Someone with that email already exists", `server/api/src/modules/platform/provisionTenant.ts:51`); `createUser` behaves the same way (`server/api/src/capabilities/actions/createUser.ts:62-67,94-95`). The "additional tenant" path described at `docs/db-design.md:348,3954` has no code (search for `tenants.create`: no hits).
- Platform admins are a separate identity with no tenant access path (`server/api/src/auth/platform-admin.ts:21-30`, `server/api/src/auth/session.ts:6`). A platform admin is not a store-chain owner.

### Inferences
- "Global login" has two meanings. **One business, many stores**: the Owner already has all stores with no auth changes; only aggregate reads and UI are missing (small auth change). **One person, several businesses**: needs memberships returned at login, a tenant picker or switch endpoint with a re-issued JWT, a way to attach an existing user to a new tenant, and per-tenant iteration for any roll-up, because RLS works one tenant per transaction (**large**). Unless several legal entities are a genuine requirement, defer it.
- With two active memberships, the `LIMIT 1` with no ordering makes the tenant a user lands in undefined. That is latent, and becomes a bug on the first multi-tenant user.
- Any new tenant-wide read silently bypasses store restrictions unless it deliberately narrows. A shared resolver for "the stores this actor may see" is required, modelled on `listMyStores`.

### Gaps
- The active `DATABASE_URL` role in deployed environments could not be checked. `prisma/README.md:73-74` requires `app_role`, and `docs/db-design.md:3956` says it has no BYPASSRLS, but only a live database can confirm it.

## 4. Capability framework

### Takeaway
A clean, reusable pipeline exists. Adding a read or action is a well-worn pattern, and adding a permission area has a precise migration template. Its only missing idea is scope: every capability is implicitly one-store or tenant-wide, with nothing declaring which.

### Cited Findings
- Pipeline: actor, permission check, policies, handler (`server/api/src/capabilities/capability.ts:6-15,103-170`). Definition fields are `name`, `kind`, `description`, `input`, `requiredPermission`, `policies`, `handler` (`server/api/src/capabilities/capability.ts:65-87`).
- Permissions are `"<area>:<level>"`, with levels `none < view < edit < delete` (`server/api/src/auth/actor.ts:25-37`, `server/api/src/shared/permissionAreas.ts:24-32`), re-read from the database on each call (`server/api/src/auth/actor.ts:39-48`).
- Policies are a supported hook but none are used: "No policies exist yet" (`server/api/src/policies/README.md:15-16`); a search for `policies:` in the code found no use.
- Error mapping: `ConflictError` gives 409 (`server/api/src/capabilities/capability.ts:147-149`, `server/api/src/app.ts:142`); `UserFacingError` comes back as `INTERNAL_ERROR`, which is HTTP 400 (`server/api/src/capabilities/capability.ts:156-158`, `server/api/src/app.ts:143`).
- Express wiring is by hand: 118 route registrations in one file (count of `app.get/post/put/delete` in `server/api/src/app.ts`). Each calls `capability.execute(getActor(req), input)` then `sendCapabilityResult` (`server/api/src/app.ts:158-170`, for example `:653-656`).
- MCP reuses the same object through `capabilityRegistry`, reads only (`server/api/src/capabilities/registry.ts:48-55,83-133`). `input` is Zod for MCP only; Express does not validate with it (`server/api/src/capabilities/capability.ts:73-77`).
- Not everything is a capability: "self" reads and platform operations are plain modules (`server/api/src/modules/self/getCurrentUser.ts:16-23`, `server/api/src/modules/self/listMyStores.ts:11-16`).
- New permission area template: widen `role_permissions_area_check`, back-fill rows, and re-create `provision_new_account` (`prisma/migrations/20261020050000_accounts_permission_area/migration.sql:1-26`). Also update `server/api/src/shared/permissionAreas.ts:8-21` and the UI list at `apps/admin/features/settings/users.ts:26-48`. `area` is `VARCHAR(20)` (`prisma/schema.prisma:304`).
- A warning from that same migration: an earlier rewrite of `provision_new_account` dropped its seeds and "a shop signed up since then started empty" (`prisma/migrations/20261020050000_accounts_permission_area/migration.sql:21-25`).

### Inferences
- Pattern for a new capability: file in `reads/` or `actions/` with `defineCapability`; call `assertStoreAccess`; route in `app.ts`; client in `apps/admin/lib`; page rule in `lib/pageAccess.ts`; and, if a read for agents, a registry entry with `description` and `input`. **Small** per capability.
- New area (for example `console`): **small**, but it must not repeat the seed-loss mistake above. Whatever re-creates `provision_new_account` must start from the latest version.

### Gaps
- None material.

## 5. MCP and OAuth

### Takeaway
A live, read-only MCP server exposes 41 reads under OAuth with PKCE, each token bound to one tenant membership. Store access follows that membership. Multi-store questions work only as one call per store, and there is no roll-up tool.

### Cited Findings
- Read-only by construction: a capability is offered only if `kind === "read"` with a description and input (`server/api/src/mcp/server.ts:18-29`); actions are never in the registry (`server/api/src/capabilities/registry.ts:48-55`).
- 41 tools (counted from `server/api/src/capabilities/registry.ts:84-132`): catalogue 4, products 5, stock 4, sales 8, customers 6, suppliers 5, finance 7, dashboard 1, stores 1. `listRoles` and `listUsers` are deliberately excluded (`server/api/src/capabilities/registry.ts:52`).
- The `area` grouping says it is so the server "can offer only the areas a caller needs" (`server/api/src/capabilities/registry.ts:57`), but `offeredReads` ignores it (`server/api/src/mcp/server.ts:23-29`); a search for `.area` finds no use on registry entries.
- Token to actor: `find_agent_actor` maps a token hash to one `(user_id, tenant_id)` and requires active membership and user (`prisma/migrations/20261109000000_oauth_connections/migration.sql:93-110`, `server/api/src/mcp/server.ts:32-40`). `agent_tokens` has `tenant_id` and `membership_id`, no store (`prisma/schema.prisma:909-910`).
- OAuth flow: discovery, registration, authorize, consent in the Admin app, token (`server/api/src/oauth/routes.ts:16-35`, `server/api/src/oauth/authorize.ts:105-137`). Consent is for the tenant and person (`server/api/src/oauth/authorize.ts:139-164`). No scopes are advertised (`server/api/src/oauth/metadata.ts:14-26`). Access tokens last 1 hour, refresh 30 days (`server/api/src/oauth/tokens.ts:5-6`).
- Limits: 60 requests per minute per token, held in process memory, "fine for one API server" (`server/api/src/mcp/rateLimit.ts:5-13`). Stateless per request (`server/api/src/mcp/server.ts:89-92`).
- `listStores` requires `settings:view` (`server/api/src/capabilities/reads/listStores.ts:16`), yet tool descriptions tell agents to "Get storeId from listStores" (`server/api/src/capabilities/reads/getDashboard.ts:112`).
- `docs/mcp-todo.html` holds no status in the file: its four static labels are `kind === "read" only`, `zod: MCP only, not Express`, `token auth`, `no actions yet` (`docs/mcp-todo.html:82-85`), and tasks load from an artifact database at view time (`docs/mcp-todo.html:211`).

### Inferences
- Multi-store questions today mean `listStores` plus one heavy `getDashboard` per store, which works but is slow and needs `settings:view`. Needed: one read for "all my stores, by store" (**medium**, shared with the console). It needs no OAuth change; narrowing still follows the membership.
- Per-tenant tokens cannot span several businesses, consistent with section 3.
- Write tools (for example an agent issuing a stop-sale) would break the current "reads only" guarantee and need a deliberate policy decision.

### Gaps
- `docs/mcp-todo.html` task statuses cannot be read from the repository. Code shows OAuth (`server/api/src/oauth/`) and rate limiting are built, consistent with commits `4203909` and `c443333`.

## 6. Selling path, stop-sale, offline and realtime

### Takeaway
The admin web till is the only working till, and it is online-only. The sale path is strong, single and server-priced, so a stop-sale check has one obvious home. The Expo POS is a shell, no realtime channel of any kind exists, and an urgent message currently has no way to reach a till.

### Cited Findings
**Sale path**
- Admin till: `usePosSale` builds the order and calls `createSale` (`apps/admin/features/point-of-sale/usePosSale.ts:183-186`), which POSTs to `/sales` (`apps/admin/lib/sales.ts:288-289`).
- Route to capability: `server/api/src/app.ts:653-656`; requires `pos:edit` (`server/api/src/capabilities/actions/createSale.ts:18`); store check then tenant transaction (`server/api/src/capabilities/actions/createSale.ts:20-23`).
- `recordSale`: idempotent on a till-generated id (`server/api/src/capabilities/sales/recordSale.ts:157-162`); prices from the database via `priceSale` (`:172`); compares to the cashier's total and raises a conflict if different (`:179-183`); writes a draft sale (`:272-289`); locks items (`:79-83,291-294`); takes stock oldest-first (`:93-143,321-327`); records payments (`:331-345`); numbers the receipt (`:385-386`); marks it completed (`:388-391`).
- Database backstops at commit or in-transaction: `trg_sale_items_require_active_variant` (BASE:718-739, trigger BASE:3404), `trg_sale_items_validate_variant_store` (BASE:3432), `trg_sales_completion_guard` (BASE:3516), forced to run early by `SET CONSTRAINTS ALL IMMEDIATE` (`server/api/src/capabilities/sales/recordSale.ts:395`).
- `sales.source` is hardcoded `"admin"` (`server/api/src/capabilities/sales/recordSale.ts:286`) and the receipt prefix is `A` per till (`:39-40`). There is no device or terminal table in the schema.

**Where a stop-sale check belongs**
- `priceSale` is shared by the preview and the real sale, and already holds the eligibility rule (`server/api/src/capabilities/sales/pricing.ts:88-93,137-140`).
- `listTillItems` decides what appears on screen (`server/api/src/capabilities/reads/listTillItems.ts:50-56,64-66`).
- The till reacts to a change only on a 409: it refreshes prices and stock when `result.conflict` is set (`apps/admin/lib/sales.ts:308`, `apps/admin/features/point-of-sale/usePosSale.ts:187-193`). The current ineligibility error is a `UserFacingError` (`server/api/src/capabilities/sales/pricing.ts:139`), which becomes HTTP 400, so the till would not refresh.

**Offline**
- Requirement: "Full capability offline, indefinitely" at P0 (`docs/requirements.md:336-337`), and Phase 01 scope (`docs/requirements.md:475`).
- Reality: `apps/pos` is a shell. The home screen says "Foundation is running. Product workflows are built feature by feature" (`apps/pos/app/index.tsx:11-14`), `features/` holds only a README (`apps/pos/features/README.md:3-5`), and `local-db` and `sync` are interfaces that "nothing in the app imports" (`apps/pos/services/local-db/index.ts:1-5`, `apps/pos/services/sync/index.ts:1-5`, `apps/pos/services/README.md:13-19`). No SQLite or sync dependency exists (`apps/pos/package.json:15-29`).
- The native client cannot authenticate: `fetch` calls send no credentials or token (`apps/pos/services/api/client.ts:19-37`), the API accepts only the cookie for tenant routes (`server/api/src/auth/requireTenantUser.ts:21-27`), and its own sign-in says it "isn't connected" (`apps/pos/services/api/auth.ts:7-18`; the comment that the server has no `/auth/sign-in` is now stale, `server/api/src/app.ts:202`).
- The web till has no offline mode: a failed `fetch` shows a banner and throws (`apps/admin/lib/apiFetch.ts:15-31`). No service worker or PWA library in `apps/admin` (search for `serviceWorker|workbox|next-pwa`: no hits).
- The server is shaped for a future upload: a till-made id and an `occurredAt` time (`server/api/src/capabilities/sales/recordSale.ts:20-24,263-269`).

**Realtime and messaging channels**
- Event bus: an in-process `EventEmitter` (`server/api/src/events/bus.ts:3-6,14-27`), "no-op-by-default" (`server/api/src/events/README.md:4-7`). No callers: nothing imports `events/bus` and there are no `publish(` or `subscribe(` calls in `server/api/src`.
- No WebSocket, SSE, `pg_notify`, outbox, push or FCM in source (repo-wide search). `eventsource` appears only as a transitive lockfile dependency (`pnpm-lock.yaml:7380`). `GET /mcp` returns 405 (`server/api/src/mcp/server.ts:107-110`).
- Deliberately deferred (`README.md:102-105`).
- The till fetches items on mount and after a 409, with no polling (`apps/admin/features/point-of-sale/usePosSale.ts:81-102,187-193`).

### Inferences
- Stop-sale belongs in `priceSale` immediately after the existing check at line 138, thrown as `ConflictError` so the till refreshes, with `listTillItems` filtering the same rule, and a database trigger as backstop. **Medium**, mostly because of the new rule table and the UI.
- "Offline" is not a current feature. A stop-sale cannot be guaranteed for a device that is offline. Once offline exists, the server must decide what to do with a sale uploaded later: compare `occurredAt` to when the rule took effect, and accept but flag rather than reject (a sale that physically happened cannot be un-happened).
- An urgent message today has no path. The cheapest honest route is the till polling a notices endpoint every 15 to 30 seconds and on window focus, displayed in the existing `PosNotices` slot (`apps/admin/features/point-of-sale/PosNotices.tsx:13`). SSE is a next step. In-process delivery breaks at more than one API instance, as the rate limiter's comment already warns (`server/api/src/mcp/rateLimit.ts:7-8`).

### Gaps
- Deployment topology (how many API instances) is not in the repo; `docker-compose.yml` defines only Postgres.

## 7. Variant and batch status at sale time

### Takeaway
Product-level and variant-level blocks exist and are enforced twice. They are per store and share one flag with lifecycle. There is no batch-level block at all, and the table's grants make adding one to `inventory_batches` itself awkward.

### Cited Findings
- `sellables.status` is `active|archived` (BASE:2048); `variants.status` is `active|deactivated` (BASE:2165); both reversible and combined with AND (`docs/db-design.md:1270-1279`).
- `sellables.is_sellable` is the catalogue flag, default false (`prisma/schema.prisma:518`); made-to-order items must always be sellable (`prisma/migrations/20261014010000_catalogue_sellable/migration.sql:21-23`).
- At sale time, the application refuses if `!is_sellable`, or either status is not active (`server/api/src/capabilities/sales/pricing.ts:137-140`). The database trigger checks both statuses but not `is_sellable` (BASE:718-739).
- The till's list uses the same three conditions (`server/api/src/capabilities/reads/listTillItems.ts:50-56,65`).
- Deactivating affects only one variant of one store (`server/api/src/capabilities/actions/setVariantStatus.ts:12,26-29`).
- Batches have no status column (`prisma/schema.prisma:89-102`; "no `status` column at all", `docs/db-design.md:983`).
- Allocation filters only `available_quantity > 0` (`server/api/src/capabilities/sales/recordSale.ts:93-100`).
- `app_role` can only `SELECT, INSERT` `inventory_batches` (BASE:4616), and a trigger makes every field except `available_quantity` immutable (BASE:3201).
- The documented "barcode picks an exact batch" flow (`docs/db-design.md:1310`) is not implemented: `takeStock` is FIFO only, and the till's "barcode" search matches SKU (`apps/admin/features/point-of-sale/PosProductGrid.tsx:39-43`; `TillItem` has no barcode, `apps/admin/lib/till.ts:9-23`).

### Inferences
- A chain-wide stop-sale cannot be done by flipping `status`: a variant has no cross-store identity, and flipping would destroy the prior state. Use a separate rule table that can be lifted and audited.
- Batch-level block (recall): **medium**, as a separate table checked in `takeStock` and in every on-hand figure. Adding a column would need new grants and a change to the immutability trigger.
- Because allocation is FIFO and tills sell by variant, a batch stop only takes effect by skipping that batch at allocation, and on-hand counts must subtract it.

### Gaps
- None material.

## 8. Dashboard and reporting

### Takeaway
A single per-store dashboard exists and its maths is well separated, but it loads line-level rows into Node. That approach will not stretch to many stores, and a roll-up cannot just sum per-store results.

### Cited Findings
- `getDashboard` requires one `storeId`, `dashboard:view`, and at most 366 days (`server/api/src/capabilities/reads/getDashboard.ts:30-37,69,119,125`).
- It computes revenue, orders, profit, expenses, net, prior-period comparison, daily series, category breakdown, top products, spending, low stock, `toCollect`, `owedToVendors`, account balances and recent sales (`server/api/src/capabilities/reads/getDashboard.ts:39-66`).
- How: fetches every completed sale for the range *and* the equal earlier range, with nested lines and batches (`server/api/src/capabilities/reads/getDashboard.ts:135-177`), and aggregates in JavaScript with pure functions (`server/api/src/capabilities/dashboard/metrics.ts:1-6,93-105`). All of it runs in one transaction (`server/api/src/capabilities/reads/getDashboard.ts:130`).
- `toCollect` is tenant-wide while everything around it is per store (`server/api/src/capabilities/reads/getDashboard.ts:284-294` versus `:296-314`). Summing per-store dashboards would overcount it.
- Time zone comes from the browser (`apps/admin/lib/dashboardApi.ts:53`); `stores.timezone` is never read on the server (search for `timezone` in `server/api/src`: no hits), despite the documented `COALESCE` rule (`docs/db-design.md:182`). Money is assumed to be rupees (`server/api/src/capabilities/reads/getDashboard.ts:112`).
- Indexes: `sales (tenant_id, store_id, status)` and `(tenant_id, store_id, sold_at DESC)` (`prisma/schema.prisma:502-503`). There is no `(tenant_id, sold_at)` on sales, although `stock_movements` has one (`prisma/schema.prisma:554`). `sale_items` indexes are by `sale_id` and `(tenant_id, variant_id)` (`prisma/schema.prisma:377-378`). `purchases` and `expenses` have per-store date indexes (`prisma/schema.prisma:295,863`).
- No roll-up or report table exists among the models in `prisma/schema.prisma` (full read), and no materialized view exists (search of `prisma/migrations`). The only views are two row-level helpers: `batch_stock_on_hand` (`prisma/migrations/20261028000000_decimal_quantities/migration.sql:26`) and `customer_credit_balance` (BASE:1655).
- `createSale` and all reads share one pooled Prisma client (`server/api/src/shared/prisma.ts:11`), and interactive transactions are opened with no timeout options (`server/api/src/shared/tenantContext.ts:19`).

### Inferences
- Must be built: a roll-up read that accepts the actor's store set. Use SQL `GROUP BY store_id` over `store_id = ANY(...)`, which the existing store-first index supports, rather than N calls to `getDashboard`. **Medium.** If history grows or stores number in the tens, add a `daily_store_summary` table (**medium to large**).
- Prisma interactive transactions default to a 5-second timeout (framework knowledge, not code evidence; verify against the installed version). A long roll-up inside `runInTenantContext` is a real failure risk.
- Reusing `metrics.ts` for roll-ups gives identical definitions, but only if its inputs are aggregates; otherwise the memory problem is multiplied by store count.

### Gaps
- No production data volumes are available, so thresholds are estimates. Query plans were not run, as no database was used.

## 9. Employee data: who did what, shifts, audit

### Takeaway
Who-did-what is recorded on most financial rows, so per-employee reporting is feasible. Shifts, attendance, cash drawer sessions and an audit log do not exist as data, and the "Employees" and "Audit log" screens are local mock-ups that look real.

### Cited Findings
- `created_by` exists on: `sales` (`prisma/schema.prisma:489`), `sale_payments` (`:394`), `sale_returns` (`:453`), `stock_movements` (`:547`), `purchase_returns` (`:256`), `purchase_payments` (`:777`), `account_transfers` (`:751`), `expenses` (`:853`), `customer_credit_ledger` (`:45`), and `account_ledger` (`:897`, nullable, defaulted from the session).
- Gaps: `purchases` has no `created_by` (`prisma/schema.prisma:271-297`), and voids store a reason but not who did it (`prisma/schema.prisma:488`). `created_by` is not surfaced in `server/api/src/capabilities/sales/dto.ts` or `reads/listSales.ts` (search: no hits), and no `sales` index covers it (`prisma/schema.prisma:501-503`).
- Shifts, attendance, cash drawer or register sessions: none. A case-insensitive search of `prisma/` for `shift|attendance|cash.?drawer|cash.?register|register_session|till_session|audit_log` found only a migration comment about "the cash drawer's balance" (`prisma/migrations/20261015010000_sale_payments_account_balance/migration.sql:3-4`).
- Audit log: the screen (`apps/admin/app/(app)/settings/audit-log/page.tsx`, `apps/admin/features/settings/AuditLog.tsx:18-26`) reads an in-memory list with a hard-coded actor and IP (`apps/admin/lib/audit.ts:37-41,288-290,303-317`). There is no audit table. `server/api/src/events/README.md:9-14` treats ledgers as the audit trail.
- Employees and salaries are `localStorage` mock data (`apps/admin/features/employees/employees.ts:65-67,174-186,376`), and Slots likewise (`apps/admin/features/slots/bookings.ts:69-70,198,208`). The real people are `users` plus memberships (`server/api/src/capabilities/actions/createUser.ts:62-67`).

### Inferences
- Sales-by-employee reports: **small** (a read over `sales.created_by`). Add `created_by` to purchases and `voided_by` to sales, **small**. Real audit log: **medium**, ideally a capability-pipeline hook. Shifts and till sessions: **medium to large**, depending on cash reconciliation needs.
- The console must not build on the mock Employees or Audit modules, and they should be visibly labelled until replaced.

### Gaps
- None material.

## 10. Supply chain: transfers, indents, warehouses

### Takeaway
None of these exist. "Transfer" in the code means moving money between two accounts of one store. Foundations are decent (append-only movements, tenant-wide suppliers, a proven pattern for new batch origins), but stock transfer depends on solving cross-store product identity first.

### Cited Findings
- `createTransfer` and `listTransfers` move money between `payment_accounts` (`server/api/src/capabilities/actions/createTransfer.ts:8-15`), and the composite foreign keys force both accounts into one store (`prisma/schema.prisma:755,758`).
- Stock movement types are `PURCHASED, SOLD, PURCHASE_RETURN, SALE_RETURN, DAMAGED, LOST, INTERNAL_USE, PURCHASE_RETURN_REVERSAL, SOLD_REVERSAL, OPENING_STOCK, ADJUSTMENT_IN, ADJUSTMENT_OUT` (`prisma/migrations/20261014000000_manual_stock_adjustments/migration.sql:9-15`). No stock transfer type. The `transfer_in` and `transfer_out` values that do exist are money kinds on `account_ledger` (`prisma/migrations/20261020060000_account_ledger/migration.sql:56,175-176`), not stock.
- A case-insensitive search of `prisma/` for `indent|warehouse|stock_transfer|requisition` found nothing in schema or migrations. The design defers transfers to "paired `stock_movements` rows between stores" (`docs/db-design.md:3860`).
- `stock_movements` is append-only (BASE:3558) and applies to batches by trigger (BASE:3565). `app_role` cannot edit batches directly (BASE:4616).
- Batch origin is constrained (`prisma/migrations/20261013040000_opening_stock/migration.sql:14-16`) and guarded by a deferred trigger that wants a matching movement (`prisma/migrations/20261013050000_opening_stock_insert_guard/migration.sql:1-12`). The Opening Stock change is a working template for a new "transfer-in" origin.
- A batch in Store B must point to a variant in Store B (`prisma/schema.prisma:106`), and barcodes must be new (`prisma/schema.prisma:113`).
- `purchases` belong to one store and one tenant-wide supplier (`prisma/schema.prisma:274-275,290-291`), so central purchasing could be modelled with a warehouse as a store. The supplier reference is unique tenant-wide (BASE:2851), so one vendor invoice split across two stores would clash.

### Inferences
- Transfers: **large** alone, **medium** once variant linking exists. Build: `stock_transfers` and lines (draft, sent, received), `TRANSFER_OUT` / `TRANSFER_IN` movement types, a transfer-in batch origin with lineage to the source batch and carried `unit_cost`.
- A warehouse is cheapest as a `stores` row with a type that cannot sell (ties to section 2). Indents are a separate request-and-approve workflow on top: **medium to large**.

### Gaps
- None material.

## 11. Messaging and notifications

### Takeaway
Nothing exists: no table, no UI and no delivery channel.

### Cited Findings
- `prisma/schema.prisma` has no message, notification, announcement or task model (case-insensitive search of `prisma/`).
- UI and server search for `notification|announcement|inbox|broadcast` across `apps/admin/{app,components,features,lib}`, `apps/pos/{app,services,features}` and `server/api/src` matched only one file, an unrelated animation (`apps/admin/features/settings/ConnectClaudeAnimation.tsx`).
- The till's `PosNotices` is local, showing only load errors and cart changes (`apps/admin/features/point-of-sale/PosNotices.tsx:6-13`). `Notice` in `@zenzoo/ui-web` is a post-action confirmation (`docs/style-guide.md:136`).

### Inferences
- Broadcast with store targeting, read/acknowledge and till display: **medium** (tables, standard capabilities, one polling endpoint, one console page).

### Gaps
- None material.

## 12. Admin app structure and where a console should live

### Takeaway
The console fits best inside `apps/admin` as its own route segment, reusing session, access control and lib code. The app has only a page-local store picker, and "current store" is a single value in the browser. A separate app would have to change CORS and cookies and duplicate roughly the whole reporting component set.

### Cited Findings
**Organisation**
- `apps/admin/app/(app)/` holds all tenant pages behind `AppShell` (`apps/admin/app/(app)/layout.tsx:4-6`), which wraps `AccessProvider`, `AccessGate` and `Sidebar` (`apps/admin/components/AppShell.tsx:7-19`).
- `apps/admin/app/platform/tenants/page.tsx` sits outside that group with no shell (`apps/admin/app/platform/tenants/page.tsx:11-27`); `connect` and `sign-in` are also outside. Sign-in routes by session kind (`apps/admin/components/SignInForm.tsx:32-38`).
- Navigation and access are central: `NAV_ITEMS` and `RULES` (`apps/admin/lib/pageAccess.ts:13-28,50-75`). A page no rule matches is open to anyone signed in (`apps/admin/lib/pageAccess.ts:44-49`).

**Store context**
- Current store is one `localStorage` key (`apps/admin/lib/storeContext.ts:5,35-51`), resolved by `ensureStoreId()` (`apps/admin/lib/storeContext.ts:53-66`), which 14 other files call: 13 under `lib` and `features`, plus `StoreSwitcher` (search count). The store list is cached at module level (`apps/admin/lib/storeContext.ts:21-33`), so a newly created store is invisible until reload.
- `StoreSwitcher` exists but appears on only two pages: `apps/admin/features/transactions/TransactionsTable.tsx:214` and `apps/admin/features/settings/CategoriesSettings.tsx:220`. `Sidebar` and `AppShell` do not include it (search count 0). It hides itself with one store (`apps/admin/components/StoreSwitcher.tsx:8-12,26`) and uses a native `<select>` (`:29`) rather than the design-system `Select` (`docs/style-guide.md:130`).
- `/me` reports name, role and permissions, with no store and no tenant name (`server/api/src/modules/self/getCurrentUser.ts:5-14`).

**Route group versus new app**
- CORS allows exactly one origin (`server/api/src/app.ts:183,190`). The session is a cookie with no domain setting (`server/api/src/app.ts:216-220`).
- `apps/admin/next.config.ts:7-12` already transpiles `ui-web`, `design-tokens`, `types`, `pricing`.
- Shareable from packages: 20 component exports in `packages/ui-web/src/index.ts:1-21`; tokens and chart helpers in `packages/design-tokens/src/`; `CapabilityActor` in `packages/types/src/capability.ts`; pricing in `packages/pricing/README.md:3-6` (only needed if the console prices anything).
- Not in shared packages: `StatTile`, `TrendChart`, `BarList`, `DateRangePicker`, `PageHeader`, `FilterPills`, all in `apps/admin/components/`. The project rule says generic ones belong in `ui-web` (`apps/admin/components/README.md:3-5`).

**Style constraints**
- All values come through `useTheme()` and `textStyle()`, never hardcoded (`docs/style-guide.md:8-14`).
- One `accent` primary action per screen; `playful` never on a transactional action; border or shadow, not both (`docs/style-guide.md:43-46`).
- Web components available for a console include Table, Tabs, Card, Sheet, Select, DatePicker, Pagination, Badge (`docs/style-guide.md:126-143`).
- `app/` is for routes, `components/` must not fetch, `features/<name>` only when genuinely built (`.claude/skills/zenzoo-ui-review/references/architecture-rules.md:21-33`).

### Inferences
- Recommendation: `apps/admin/app/console/...` (or a `(console)` group containing a `console/` segment; a route group adds no URL segment and `(app)/page.tsx` already owns `/`). Give it its own layout reusing `AccessProvider` and `AccessGate`, a `features/console/`, its own nav list, and matching `RULES` entries, without which the page would be open to any signed-in user. **Medium to large**, driven by screen count, not by plumbing.
- A separate app costs more: CORS list, cookie scope across origins, and moving at least six reporting components into `ui-web`. Worth it only if the console needs separate deployment or branding.
- Store context needs one shared state with a global switcher and an "All stores" value. This is a **medium** frontend refactor, since 14 files assume exactly one store id.

### Gaps
- No design or Figma for the console was in scope, so screen count is unknown.

## 13. Synthesis: readiness, risks and recommended direction

### Takeaway
The foundation (capability pipeline, tenant isolation, per-store data, server-priced sale path) is solid and reusable. Almost everything specific to multi-store is missing. Three prerequisites come first: a create-store flow, a cross-store identity for products with a fixed SKU rule, and a shared "stores this actor may see" resolver. Native POS and offline are separate large programmes and should not be assumed by a console plan.

### (a) Readiness table

| Capability | Status | Evidence | To close | Effort | Why |
|---|---|---|---|---|---|
| Per-store catalogue, price | Exists | `prisma/schema.prisma:511,717,721` | Nothing | None | Built and used by the till |
| Store type | Missing | `prisma/schema.prisma:560-570` | Column, check, behaviours | Small (column), medium (behaviours) | Column is trivial; what each type may do is the work |
| Create a second store | Missing | `prisma/migrations/20261013030000_default_category/migration.sql:5-7` | Capability, seed, Settings page | Small to medium | Database ready; needs seeds, including accounts |
| Store-level seeding | Partial | `prisma/migrations/20261020050000_accounts_permission_area/migration.sql:76-77` | Seed Cash account | Small | Only "Others" is seeded |
| Store status enforcement | Partial | `server/api/src/shared/storeAccess.ts:19-22` | Refuse non-active stores | Small | One filter in one function |
| Tenant master catalogue with overrides | Missing | `docs/db-design.md:952,3858` | Master tables, links, publish flow, UI | Large (normalise); medium to large (link) | 31 query sites, composite keys, triggers |
| Cross-store copy or import | Missing | `server/api/src/capabilities/actions/addToCatalogue.ts:16,28-36` | Publish capability | Medium | Needs the SKU change |
| SKU rule for multi-store | Blocking | BASE:3152 | Per-store uniqueness | Small to medium | Small index, wider assumptions |
| Store switcher | Partial | `apps/admin/components/StoreSwitcher.tsx:13` | Global context, All stores | Medium | 14 files assume one id |
| Store access enforcement | Partial | `server/api/src/shared/storeAccess.ts:17-42` | Writer capability, UI | Small to medium | Enforced, not configurable |
| One-tenant owner view of all stores | Partial | `docs/db-design.md:537` | Aggregate reads, resolver | Medium | Auth already allows it |
| One login across tenants | Missing | BASE:323; `server/api/src/auth/session.ts:7` | Identity and session rework | Large | Sessions, provisioning, roll-ups |
| Capability framework | Exists | `server/api/src/capabilities/capability.ts:103-170` | Optional scope field | Small | Pattern is established |
| New permission areas | Exists (pattern) | `prisma/migrations/20261020050000_accounts_permission_area/migration.sql:1-20` | One migration | Small | Beware the seed-loss precedent |
| MCP read tools | Exists | `server/api/src/capabilities/registry.ts:83-133` | Roll-up read | Medium | Shares the console's read |
| OAuth for agents | Exists | `server/api/src/oauth/routes.ts:16-35` | Scopes, if wanted | Small to medium | Works per tenant today |
| Sale path (web till) | Exists | `server/api/src/capabilities/sales/recordSale.ts:152-402` | Nothing | None | Sound and idempotent |
| Native POS | Missing | `apps/pos/app/index.tsx:11-14` | Whole app | Large | Only a shell, no auth |
| Offline selling | Missing | `apps/pos/services/local-db/index.ts:1-5` | Local DB, sync | Large | P0 requirement, unbuilt |
| Product-level or variant-level block | Exists (per store) | `server/api/src/capabilities/sales/pricing.ts:137-140` | None for one store | None | Works per store only |
| Chain-wide stop-sale | Missing | section 7 | Rule table, checks, UI | Medium | One clear enforcement point |
| Batch-level block | Missing | `server/api/src/capabilities/sales/recordSale.ts:93-100` | Hold table, allocation | Medium | Grants forbid a simple column |
| Realtime to tills | Missing | `server/api/src/events/bus.ts:14-27` | Polling, then SSE | Small (poll), medium (SSE) | No channel at all today |
| Single-store dashboard | Exists | `server/api/src/capabilities/reads/getDashboard.ts:108-120` | Nothing | None | Works |
| Cross-store dashboard | Missing | section 8 | SQL roll-up, maybe summary table | Medium to large | Current method will not scale |
| Who-did-what | Partial | section 9 | Purchases, voids, reports | Small | Data mostly there |
| Shifts, attendance, drawer sessions | Missing | section 9 | New tables and flows | Medium to large | Nothing exists |
| Audit log | Mock only | `apps/admin/lib/audit.ts:37-41` | Table, capability hook | Medium | Screen is a stand-in |
| Employees | Mock only | `apps/admin/features/employees/employees.ts:65-67` | Real model | Medium | `localStorage` only |
| Stock transfer | Missing | `prisma/migrations/20261014000000_manual_stock_adjustments/migration.sql:9-15` | Tables, movements, origin | Large, medium after linking | Needs cross-store identity |
| Indents, warehouses | Missing | section 10 | Workflow; warehouse as store type | Medium to large | Depends on store types and transfers |
| Broadcast messaging | Missing | section 11 | Tables, capability, poll, UI | Medium | Nothing exists |
| Global console host | Partial | `apps/admin/components/AppShell.tsx:7-19` | Segment, layout, screens | Medium to large | Screens drive the cost |

### (b) Top architectural risks
1. **No cross-store product identity, and a tenant-wide SKU rule that actively blocks one** (BASE:3152). Transfers, chain catalogue, chain stop-sale and product-level roll-ups all depend on it, so it should be resolved first.
2. **Store restriction is application-only and has no writer** (`server/api/src/shared/storeAccess.ts:17-42`). The moment staff are restricted, every tenant-wide read becomes a possible leak; customers already cross stores by design.
3. **The dashboard pattern does not scale** (`server/api/src/capabilities/reads/getDashboard.ts:135-177`), and summing per-store results double-counts `toCollect`. Copying it per store risks timeouts inside one transaction.
4. **The offline P0 and urgent stop-sale pull against each other** (`docs/requirements.md:336-337`). A plan must not assume instant enforcement. Until a native POS exists the point is moot, but the rule's semantics should be designed now.
5. **Browser-held, single-store context** (`apps/admin/lib/storeContext.ts:5`). With more stores, the same page can silently act on a different store, because the switcher appears only on two pages and persists globally.
6. **Status is not enforced** for stores or tenants (`server/api/src/shared/storeAccess.ts:19-22`), so suspended means little today.
7. **Mock modules resemble real ones** (`apps/admin/lib/audit.ts:37-41`, `apps/admin/features/employees/employees.ts:65-67`). A plan could wrongly count them as "built".
8. **In-process assumptions** in the bus and rate limiter (`server/api/src/events/bus.ts:14`, `server/api/src/mcp/rateLimit.ts:7-8`) cap realtime at one API instance.
9. **Fragile database-function changes**: rewrites of `provision_new_account` have already lost seed data once (`prisma/migrations/20261020050000_accounts_permission_area/migration.sql:21-25`), and this work will touch it again.
10. **Documentation drift** (`docs/db-design.md:984,1314`). Plan from the code.

### (c) Recommended minimal schema and scope direction
All SQL below is **proposed**; none of it exists.

**Store types.** Add a constrained column and keep behaviours in one server-side map rather than branching across the code (the spirit of `docs/requirements.md:166`).
```sql
ALTER TABLE stores ADD COLUMN store_type VARCHAR(20) NOT NULL DEFAULT 'retail'
  CHECK (store_type IN ('retail', 'warehouse', 'cafe', 'service'));
```
Selling should be refused for a type that cannot sell, in the same place store status gets enforced. The value list is a placeholder pending a product decision.

**Tenant catalogue with overrides.** Keep store `sellables` and `variants` as the sold records, so `priceSale` (`server/api/src/capabilities/sales/pricing.ts:106-127`), stock, foreign keys and triggers stay untouched. Add a master and links.
```sql
CREATE TABLE catalogue_masters (id, tenant_id, name, kind, default_category_name, ...);
CREATE TABLE catalogue_master_variants (
  id, tenant_id, master_id, name, sku, default_price, unit_id, ...,
  UNIQUE (tenant_id, sku)
);
ALTER TABLE sellables ADD COLUMN master_id UUID;           -- nullable: local-only items stay valid
ALTER TABLE variants  ADD COLUMN master_variant_id UUID,
                      ADD COLUMN price_source VARCHAR(10) NOT NULL DEFAULT 'store';
                      -- 'master' rows follow publishes; 'store' rows are overrides
CREATE UNIQUE INDEX ON variants (tenant_id, store_id, master_variant_id)
  WHERE master_variant_id IS NOT NULL;
DROP INDEX idx_variants_tenant_sku_unique;
CREATE UNIQUE INDEX idx_variants_store_sku_unique ON variants (tenant_id, store_id, sku)
  WHERE sku IS NOT NULL;
```
A "publish" action upserts store rows for selected stores, resolving categories by name because categories stay per store. Only `price_source = 'master'` rows change, so a store override survives. `generateSku` (`server/api/src/capabilities/products/sku.ts:20-37`) and the clash message move to per-store scope. Existing rows stay valid as unlinked local items, so no destructive migration is needed. The fuller `docs/db-design.md:3858` model can follow later if it is needed.

**Global scope within a tenant.** Keep RLS tenant-only and `CapabilityActor` as it is. Add one resolver, and optionally a declared scope on capabilities:
- `resolveStoreScope(actor, requestedIds?)` returns the permitted store ids once per request, reusing `listMyStores` logic and narrowing rather than erroring.
- New permission area `console` via the known template (Owner gets it automatically through the seed and back-fill).
- A restricted employee gets the same screens narrowed to their stores.
- Build the missing `membership_store_access` writer at the same time.

**Across tenants.** Defer until there is a real multi-entity customer. Then: return all memberships at login, add `POST /auth/switch-tenant` to re-issue the JWT, order the lookup deterministically, and roll up by iterating `runInTenantContext` per tenant rather than weakening RLS.

**Broadcast messaging.**
```sql
CREATE TABLE messages (
  id, tenant_id, created_by, kind VARCHAR(20),   -- notice | urgent | stop_sale
  title, body, created_at, expires_at
);
CREATE TABLE message_targets  (tenant_id, message_id, store_id);  -- no rows = all stores
CREATE TABLE message_receipts (tenant_id, message_id, store_id, user_id, read_at, acknowledged_at);
```
Standard `tenant_isolation` policy and tenant-prefixed composite foreign keys. Delivery: `GET /till/notices?storeId=&since=` polled every 15 to 30 seconds and on focus, shown via `PosNotices`. Publish to the bus when created so SSE can be added without a schema change.

**Stop-sale.** A separate, liftable rule table, not a status flip.
```sql
CREATE TABLE stop_sale_rules (
  id, tenant_id,
  store_id UUID,              -- NULL = every store
  master_variant_id UUID, variant_id UUID, batch_id UUID,  -- exactly one (CHECK)
  reason TEXT NOT NULL, effective_from TIMESTAMPTZ NOT NULL DEFAULT now(),
  lifted_at TIMESTAMPTZ, created_by UUID NOT NULL
);
```
Enforcement order: (1) `priceSale`, throwing `ConflictError` so tills refresh; (2) `listTillItems`, hiding the item and excluding held batches from on-hand; (3) `takeStock`, skipping batch-level holds; (4) an extension of `sale_items_require_active_variant` as backstop; (5) one `messages` row of kind `stop_sale` so tills are told why. When offline arrives: accept a sale whose `occurredAt` precedes `effective_from`, and accept but flag one after it.

**Suggested order.** (1) `createStore` with seeds, `store_type`, status enforcement. (2) The store-scope resolver, access writer and global store context. (3) Console shell plus roll-up read, shared with MCP. (4) SKU rule and master catalogue. (5) Messaging and stop-sale with polling. (6) Transfers. Native POS and offline remain a separate track.

### Gaps
- Real data (SKU collisions, volumes) and live query plans were unavailable because no database was used.
- Effort labels are engineering judgement from code reading, not estimates validated against team velocity.
- The set of store types, whether multiple legal entities are required, and required stop-sale guarantees are product decisions not recorded in the repository.
