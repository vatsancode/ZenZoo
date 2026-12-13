// M7: who can do what (owner, manager, cashier), a switched-off user, store limits, and that a
// second business can't see or touch this one's data.
import { writeFileSync } from "node:fs";
import { Session, newId } from "../lib/api.mjs";
import { seed, signedIn, Results } from "../lib/context.mjs";
import { one, q } from "../lib/db.mjs";
import { databaseTieouts, printTieouts } from "../lib/tieouts.mjs";

const r = new Results("M7 roles and stores");
const owner = await signedIn("owner");
const manager = await signedIn("manager");
const cashier = await signedIn("cashier");
const main = seed.stores.main;
const branch = seed.stores.branch;
const V = seed.variants;
const M = seed.methods;
const ok = (id, what, cond, actual) => (cond ? r.pass(id, what) : r.bug(id, what, "as described", actual));
const sale = (s, storeId = main, sku = "PENB", method = "CASH@main") =>
  s.raw("POST", "/sales", { storeId, id: newId(), lines: [{ variantId: V[sku], quantity: 1 }], expectedTotal: sku === "PENB" ? "11.80" : "10.00", payments: [{ paymentMethodId: M[method], amount: sku === "PENB" ? "11.80" : "10.00" }] });

// ---------- What each role can and can't do ----------
// [label, method, path, body, owner?, manager?, cashier?]  (true = should be allowed)
const pen = seed.variants.PENB;
const matrix = [
  ["make a sale", () => sale, true, true, true],
  ["see sales list", (s) => s.raw("GET", `/sales?storeId=${main}`), true, true, true],
  ["see dashboard", (s) => s.raw("GET", `/dashboard?storeId=${main}&from=2026-12-01&to=2026-12-31&timeZone=Asia/Kolkata`), true, true, false],
  ["see GST report", (s) => s.raw("GET", `/gst-report?storeId=${main}&month=2026-12`), true, true, false],
  ["add a customer", (s) => s.raw("POST", "/customers", { name: `Walk ${newId().slice(0, 6)}`, phone: `98${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}` }), true, true, true],
  ["see purchases", (s) => s.raw("GET", `/purchases?storeId=${main}`), true, true, false],
  ["create a purchase", (s) => s.raw("POST", "/purchases", { storeId: main, supplierId: seed.suppliers.paper, purchaseDate: "2026-12-12", items: [{ variantId: pen, quantity: 1, unitCost: 5 }] }), true, true, false],
  ["add stock by hand", (s) => s.raw("POST", `/variants/${pen}/movements`, { batchId: null, action: "add", quantity: 1, unitCost: 6, note: "role test" }), true, true, false],
  ["change a price", (s) => s.raw("PUT", `/variants/${V.MILK}`, { name: "Milk 1 L", sku: "MILK", basePrice: 30, gstRate: 0, gstIncluded: false }), true, true, false],
  ["add an expense", (s) => s.raw("POST", "/expenses", { storeId: main, date: "2026-12-12", status: "pending", lines: [{ categoryId: one(`SELECT id FROM expense_categories WHERE tenant_id = ${q(seed.tenantId)} LIMIT 1`).id, amount: 1 }] }), true, true, false],
  ["move money between accounts", (s) => s.raw("POST", "/account-transfers", { storeId: main, fromAccountId: seed.bankAccountId, toAccountId: seed.accounts["main@global"], amount: 1, date: "2026-12-12" }), true, true, false],
  ["see account balances", (s) => s.raw("GET", `/accounts?storeId=${main}`), true, true, false],
  ["switch store GST", (s) => s.raw("PUT", `/stores/${branch}/gst`, { enabled: false, gstin: "", businessName: "", address: "", addressSame: true }), true, false, false],
  ["see users", (s) => s.raw("GET", "/users"), true, false, false],
  ["create a user", (s) => s.raw("POST", "/users", { name: "Role Test", email: `x${newId().slice(0, 6)}@zenzoo.test`, password: "Xyz#12345678", roleId: one(`SELECT id FROM roles WHERE tenant_id = ${q(seed.tenantId)} AND name = 'Cashier'`).id }), true, false, false],
  ["edit a role", (s) => s.raw("PUT", `/roles/${one(`SELECT id FROM roles WHERE tenant_id = ${q(seed.tenantId)} AND name = 'Cashier'`).id}`, { name: "Cashier", description: "x", permissions: { pos: "edit", sales: "delete", customers: "edit" } }), true, false, false],
];
for (const [what, call, ...allowed] of matrix) {
  for (const [who, s, allow] of [["owner", owner, allowed[0]], ["manager", manager, allowed[1]], ["cashier", cashier, allowed[2]]]) {
    const res = what === "make a sale" ? await sale(s) : await call(s);
    const allowedNow = res.status < 300;
    const id = `M7-R ${who}: ${what}`;
    if (allowedNow === allow) r.pass(id, allow ? "allowed" : `blocked (${res.status})`);
    else r.bug(id, `${who} ${allow ? "should" : "should not"} be able to ${what}`, allow ? "allowed" : "blocked", `${res.status} ${JSON.stringify(res.body).slice(0, 140)}`);
  }
}
// Put the Cashier role back in case the owner's edit changed it.
await owner.raw("PUT", `/roles/${one(`SELECT id FROM roles WHERE tenant_id = ${q(seed.tenantId)} AND name = 'Cashier'`).id}`, { name: "Cashier", description: "Takes sales at the counter.", permissions: { dashboard: "none", stocks: "none", catalogue: "none", vendors: "none", purchases: "none", expenses: "none", pos: "edit", sales: "view", customers: "edit", settings: "none", users: "none", accounts: "none" } });

// Returns and cancels: a cashier has sales "view" only.
{
  const s = await sale(owner);
  const item = one(`SELECT id FROM sale_items WHERE sale_id = ${q(s.body.id)}`).id;
  const cr = await cashier.raw("POST", `/sales/${s.body.id}/returns`, { storeId: main, id: newId(), reason: "x", items: [{ saleItemId: item, quantity: 1 }], refund: { mode: "money", paymentMethodId: M["CASH@main"] } });
  ok("M7-C1", "cashier can't make a refund", cr.status === 403, cr.status);
  const cv = await cashier.raw("POST", `/sales/${s.body.id}/void`, { storeId: main, reason: "x" });
  ok("M7-C2", "cashier can't cancel a sale", cv.status === 403, cv.status);
  const mv = await manager.raw("POST", `/sales/${s.body.id}/void`, { storeId: main, reason: "manager cancel" });
  ok("M7-C3", "manager can cancel a sale", mv.status < 300, mv.status);
  const cpay = await cashier.raw("POST", `/customers/${seed.customers.priya}/payments`, { storeId: main, amount: "1", paymentMethodId: M["CASH@main"], keepExtraAsCredit: true });
  r.info("M7-C4", `cashier taking a customer's due payment (customers:edit): ${cpay.status} ${cpay.body?.error ?? "allowed"}`);
  const cs = await cashier.raw("POST", "/sales", { storeId: main, id: newId(), customerId: seed.customers.ravi, lines: [{ variantId: V.MILK, quantity: 1 }], expectedTotal: "30.00", onAccountAmount: "30.00", payments: [] });
  r.info("M7-C5", `cashier putting a bill on a customer's account (pay later): ${cs.status} ${cs.body?.error ?? "allowed"}`);
}

// ---------- Store limits (O1): everyone with a role reaches every store ----------
{
  const mb = await sale(manager, branch, "BRPEN", "CASH@branch");
  r.info("M7-S1", `manager selling in Branch: ${mb.status < 300 ? "allowed" : mb.status} - there is no setting to limit a user to certain stores`);
  const cb = await sale(cashier, branch, "BRPEN", "CASH@branch");
  r.info("M7-S2", `cashier selling in Branch: ${cb.status < 300 ? "allowed" : cb.status}`);
  // Cross-store mixes in one request.
  const mix = await owner.raw("POST", "/sales", { storeId: main, id: newId(), lines: [{ variantId: V.PENB, quantity: 1 }], expectedTotal: "11.80", payments: [{ paymentMethodId: M["CASH@branch"], amount: "11.80" }] });
  ok("M7-S3", "Main sale paid with Branch's cash method is refused", mix.status >= 400, `${mix.status} ${JSON.stringify(mix.body).slice(0, 120)}`);
  const s = await sale(owner);
  const item = one(`SELECT id FROM sale_items WHERE sale_id = ${q(s.body.id)}`).id;
  const wrongStore = await owner.raw("POST", `/sales/${s.body.id}/returns`, { storeId: branch, id: newId(), reason: "x", items: [{ saleItemId: item, quantity: 1 }], refund: { mode: "money", paymentMethodId: M["CASH@branch"] } });
  ok("M7-S4", "returning a Main sale while in Branch (refund from Branch drawer) is refused", wrongStore.status >= 400, `${wrongStore.status} ${JSON.stringify(wrongStore.body).slice(0, 120)}`);
  const refundOther = await owner.raw("POST", `/sales/${s.body.id}/returns`, { storeId: main, id: newId(), reason: "x", items: [{ saleItemId: item, quantity: 1 }], refund: { mode: "money", paymentMethodId: M["CASH@branch"] } });
  ok("M7-S5", "Main return refunded from Branch's cash method is refused", refundOther.status >= 400, `${refundOther.status} ${JSON.stringify(refundOther.body).slice(0, 120)}`);
  const xfer = await owner.raw("POST", "/purchases", { storeId: main, supplierId: seed.suppliers.paper, purchaseDate: "2026-12-12", items: [{ variantId: V.BRPEN, quantity: 1, unitCost: 5 }] });
  ok("M7-S6", "Main purchase with a Branch item is refused", xfer.status >= 400, xfer.status);
}

// ---------- A switched-off user ----------
{
  const cashierUser = one(`SELECT m.user_id AS id FROM tenant_memberships m JOIN roles r ON r.id = m.role_id WHERE m.tenant_id = ${q(seed.tenantId)} AND r.name = 'Cashier'`).id;
  const before = await sale(cashier);
  ok("M7-U1", "cashier sells before being switched off", before.status === 201, before.status);
  const off = await owner.raw("PUT", `/users/${cashierUser}/status`, { disabled: true });
  ok("M7-U2", "owner switches the cashier off", off.status < 300, `${off.status} ${JSON.stringify(off.body).slice(0, 120)}`);
  const after = await sale(cashier);
  ok("M7-U3", "the cashier's open session stops working at once", after.status === 401 || after.status === 403, after.status);
  const again = new Session("cashier-again");
  let signedInAgain = true;
  try { await again.signIn("qa-cashier@zenzoo.test", "QaCashier#2026"); } catch { signedInAgain = false; }
  ok("M7-U4", "a switched-off user can't sign in", !signedInAgain, signedInAgain);
  await owner.raw("PUT", `/users/${cashierUser}/status`, { disabled: false });
  const back = new Session("cashier-back");
  await back.signIn("qa-cashier@zenzoo.test", "QaCashier#2026");
  ok("M7-U5", "switched back on, the cashier can sell again", (await sale(back)).status === 201, "");
  const ownerMembership = one(`SELECT m.user_id AS id FROM tenant_memberships m JOIN roles r ON r.id = m.role_id WHERE m.tenant_id = ${q(seed.tenantId)} AND r.is_owner_role`).id;
  const selfOff = await owner.raw("PUT", `/users/${ownerMembership}/status`, { disabled: true });
  ok("M7-U6", "the owner can't switch themself off (would lock the business out)", selfOff.status >= 400, `${selfOff.status} ${JSON.stringify(selfOff.body).slice(0, 120)}`);
  if (selfOff.status < 300) await owner.raw("PUT", `/users/${ownerMembership}/status`, { disabled: false });
}

// ---------- A second business can't reach this one ----------
{
  const platform = new Session("platform");
  await platform.signIn("qa-platform@zenzoo.test", "QaPlatform#2026");
  const other = await platform.raw("POST", "/platform-admin/tenants", { ownerEmail: "qa-other@zenzoo.test", ownerPassword: "QaOther#2026x", ownerFirstName: "Other", ownerLastName: "Owner", tenantName: "Other Shop", tenantSlug: "other-shop", storeName: "Other", storeCode: "other" });
  const them = new Session("other");
  await them.signIn("qa-other@zenzoo.test", "QaOther#2026x");
  const someSale = one(`SELECT id FROM sales WHERE store_id = ${q(main)} LIMIT 1`).id;
  const checks = [
    ["read a QA Traders sale", them.raw("GET", `/sales/${someSale}?storeId=${main}`)],
    ["list QA Traders' Main sales", them.raw("GET", `/sales?storeId=${main}`)],
    ["read a QA Traders customer", them.raw("GET", `/customers/${seed.customers.priya}`)],
    ["sell QA Traders' pen in their own store", them.raw("POST", "/sales", { storeId: other.body?.storeId, id: newId(), lines: [{ variantId: V.PENB, quantity: 1 }], expectedTotal: "11.80", payments: [] })],
    ["sell in QA Traders' Main store", them.raw("POST", "/sales", { storeId: main, id: newId(), lines: [{ variantId: V.PENB, quantity: 1 }], expectedTotal: "11.80", payments: [{ paymentMethodId: M["CASH@main"], amount: "11.80" }] })],
    ["move QA Bank money", them.raw("POST", "/account-transfers", { storeId: main, fromAccountId: seed.bankAccountId, toAccountId: seed.accounts["main@global"], amount: 1, date: "2026-12-12" })],
    ["see QA Traders' dashboard", them.raw("GET", `/dashboard?storeId=${main}&from=2026-12-01&to=2026-12-31`)],
  ];
  for (const [what, p] of checks) {
    const res = await p;
    const leaked = res.status < 300 && JSON.stringify(res.body).length > 2 && !(Array.isArray(res.body) && res.body.length === 0) && !(res.body?.sales && res.body.sales.length === 0);
    ok(`M7-T ${what}`, `another business can't ${what}`, !leaked, `${res.status} ${JSON.stringify(res.body).slice(0, 160)}`);
  }
  const theirStores = await them.get("/stores");
  ok("M7-T stores", "another business sees only its own store", (Array.isArray(theirStores) ? theirStores : theirStores.stores ?? []).every((s) => s.id !== main && s.id !== branch), JSON.stringify(theirStores).slice(0, 160));
}

printTieouts(databaseTieouts(seed.tenantId));
writeFileSync(new URL("../results/m7.json", import.meta.url), JSON.stringify(r.items, null, 2));
console.log(`\nM7 done: ${r.items.length} checks, ${r.items.filter((i) => i.verdict === "BUG").length} bugs`);
