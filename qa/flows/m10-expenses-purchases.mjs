// M10: purchases beside bills on the Expenses page. Paid status follows the payments, the list and
// tiles match the raw rows, drafts and cancelled purchases stay out, a role without Purchases sees
// bills only, and it stays quick with thousands of rows.
import { writeFileSync } from "node:fs";
import { seed, signedIn, Results } from "../lib/context.mjs";
import { bulkWrite, one, q, rows } from "../lib/db.mjs";

const r = new Results("m10");
const owner = await signedIn("owner");
const main = seed.stores.main;
const tenant = q(seed.tenantId);
const day = "2026-12-15";
const get = async (path, who = owner) => (await who.raw("GET", path)).body;
const list = (extra = "", who) => get(`/expenses?storeId=${main}&pageSize=50${extra}`, who);
const tiles = (extra = "", who) => get(`/expenses/summary?storeId=${main}${extra}`, who);

// --- One purchase through draft, ordered, part paid, paid and cancelled ---
const supplier = one(`SELECT id, name FROM suppliers WHERE tenant_id = ${tenant} LIMIT 1`);
const method = one(`SELECT id FROM payment_methods WHERE tenant_id = ${tenant} LIMIT 1`);
const buy = (ref) =>
  owner.raw("POST", "/purchases", {
    storeId: main, supplierId: supplier.id, referenceNumber: ref, purchaseDate: day, adjustmentAmount: 0, taxAmount: 0,
    items: [{ variantId: seed.variants.MILK, quantity: 10, unitCost: 100, discountAmount: 0, taxAmount: 0 }],
  });
const draft = await buy("M10-A");
if (!draft.body?.id) throw new Error(`purchase not created: ${draft.status} ${JSON.stringify(draft.body)}`);
const id = draft.body.id;
const label = async () => {
  const p = await get(`/purchases/${id}`);
  const row = (await list("&q=M10-A")).items[0];
  return [p.paymentStatus, Number(p.paidAmount), Number(p.owedAmount), row?.type ?? null, row?.paymentStatus ?? null, row ? Number(row.owedAmount) : null];
};
const pay = async (amount) => {
  const res = await owner.raw("POST", `/purchases/${id}/payments`, { paymentMethodId: method.id, paymentAccountId: seed.bankAccountId, amount, date: day });
  if (res.status >= 300) throw new Error(`payment refused: ${res.status} ${JSON.stringify(res.body)}`);
};
const setStatus = async (purchaseId, status) => {
  const res = await owner.raw("PUT", `/purchases/${purchaseId}/status`, { status });
  if (res.status >= 300) throw new Error(`status refused: ${res.status} ${JSON.stringify(res.body)}`);
};
r.eq("M10-1", "a draft has no label and isn't in Expenses", [null, 0, 0, null, null, null], await label());
await setStatus(id, "ordered");
r.eq("M10-2", "ordered: to pay", ["pending", 0, 1000, "purchase", "pending", 1000], await label());
const before = await tiles();
await pay(400);
r.eq("M10-3", "400 of 1000: partly paid", ["partly_paid", 400, 600, "purchase", "partly_paid", 600], await label());
const after = await tiles();
r.eq("M10-4", "tiles: 400 moves from To pay to Paid", [400, -400, 400, 0],
  [after.paid - before.paid, after.toPay - before.toPay, after.paidPurchases - before.paidPurchases, after.paidBills - before.paidBills]);
r.eq("M10-5", "a part paid purchase is under To pay, not Paid", [1, 0], [(await list("&q=M10-A&status=pending")).total, (await list("&q=M10-A&status=paid")).total]);
// Two payments at the same moment must both count.
await Promise.all([pay(250), pay(350)]);
r.eq("M10-6", "two payments at once: fully paid", ["paid", 1000, 0, "purchase", "paid", 0], await label());
r.eq("M10-7", "found by the account that paid it", 1, (await list(`&q=M10-A&accounts=${seed.bankAccountId}`)).total);
const cancelled = (await buy("M10-B")).body.id;
await setStatus(cancelled, "ordered");
await setStatus(cancelled, "cancelled");
r.eq("M10-8", "a cancelled purchase isn't in Expenses", 0, (await list("&q=M10-B")).total);

// --- Thousands of rows: 4,000 bills and 4,000 purchases over a year ---
const category = one(`SELECT id FROM expense_categories WHERE tenant_id = ${tenant} LIMIT 1`).id;
const me = q(seed.users.owner.id);
bulkWrite(`
  INSERT INTO expenses (id, tenant_id, store_id, expense_date, payee, status, due_date, paid_date, payment_account_id, total, expense_category_id, created_by)
    SELECT uuidv7(), ${tenant}, ${q(main)}, date '2026-01-01' + n % 350, 'M10 payee ' || n,
           CASE WHEN n % 5 = 0 THEN 'pending' ELSE 'paid' END, CASE WHEN n % 5 = 0 THEN date '2026-01-01' + n % 350 END,
           CASE WHEN n % 5 = 0 THEN NULL ELSE date '2026-01-01' + n % 350 END, CASE WHEN n % 5 = 0 THEN NULL ELSE ${q(seed.bankAccountId)}::uuid END,
           100 + n % 90, ${q(category)}, ${me} FROM generate_series(1, 4000) n;
  INSERT INTO expense_lines (tenant_id, expense_id, description, amount)
    SELECT tenant_id, id, 'M10 line', total FROM expenses WHERE payee LIKE 'M10 payee %';
  INSERT INTO purchases (id, tenant_id, store_id, supplier_id, reference_number, purchase_date, status, subtotal_amount, total_amount, received_at, paid_amount)
    SELECT uuidv7(), ${tenant}, ${q(main)}, ${q(supplier.id)}, 'M10-BULK-' || n, date '2026-01-01' + n % 350,
           (ARRAY['ordered','received','draft','cancelled'])[1 + n % 4], 1000, 1000, CASE WHEN n % 4 = 1 THEN now() END, CASE WHEN n % 4 < 2 THEN (n % 3) * 500 ELSE 0 END
      FROM generate_series(1, 4000) n`);

const from = "2026-03-01";
const to = "2026-09-30";
const range = `&from=${from}&to=${to}`;
// Worked out a second way, straight from the tables.
const raw = one(`SELECT
  (SELECT count(*) FROM expenses WHERE store_id = ${q(main)} AND expense_date BETWEEN ${q(from)} AND ${q(to)})::int bills,
  (SELECT sum(total) FROM expenses WHERE store_id = ${q(main)} AND status = 'paid' AND expense_date BETWEEN ${q(from)} AND ${q(to)})::float paid_bills,
  (SELECT count(*) FROM purchases WHERE store_id = ${q(main)} AND status IN ('ordered','received') AND purchase_date BETWEEN ${q(from)} AND ${q(to)})::int purchases,
  (SELECT sum(paid_amount) FROM purchases WHERE store_id = ${q(main)} AND status IN ('ordered','received') AND purchase_date BETWEEN ${q(from)} AND ${q(to)})::float paid_purchases,
  ((SELECT sum(total) FROM expenses WHERE store_id = ${q(main)} AND status = 'pending')
   + (SELECT sum(greatest(total_amount - paid_amount, 0)) FROM purchases WHERE store_id = ${q(main)} AND status IN ('ordered','received')))::float to_pay`);
const s = await tiles(range);
r.eq("M10-9", "tiles match the raw rows", [raw.bills, raw.paid_bills, raw.purchases, raw.paid_purchases, raw.to_pay],
  [s.bills, Number(s.paidBills), s.purchases, Number(s.paidPurchases), Number(s.toPay)]);

// Every page in turn, several at a time: each row once, in order, nothing missing.
const first = await list(range);
const pages = Array.from({ length: Math.ceil(first.total / 50) }, (_, i) => i + 1);
const seen = [];
for (let i = 0; i < pages.length; i += 6)
  for (const page of await Promise.all(pages.slice(i, i + 6).map((n) => list(`${range}&page=${n}`)))) seen.push(...page.items);
r.eq("M10-10", "every page together: each row exactly once", [raw.bills + raw.purchases, raw.bills + raw.purchases], [seen.length, new Set(seen.map((x) => x.id)).size]);
r.eq("M10-11", "newest first across both kinds", true, seen.every((x, i) => i === 0 || seen[i - 1].date >= x.date));
const bill = seen.find((x) => x.type === "bill" && x.payee?.startsWith("M10"));
r.eq("M10-12", "bills keep their items and category for the edit form", [1, category], [bill?.lines.length, bill?.categoryId]);
r.eq("M10-13", "type filter", [raw.bills, raw.purchases], [(await list(`${range}&type=bill`)).total, (await list(`${range}&type=purchase`)).total]);

// --- A role that can open Expenses but not Purchases ---
const manager = await signedIn("manager");
const role = one(`SELECT role_id FROM tenant_memberships WHERE tenant_id = ${tenant} AND user_id = ${q(seed.users.manager.id)}`).role_id;
const access = (area) => one(`SELECT access_level FROM role_permissions WHERE role_id = ${q(role)} AND area = ${q(area)}`)?.access_level ?? "none";
const was = { expenses: access("expenses"), purchases: access("purchases") };
const setAccess = (area, level) => bulkWrite(`INSERT INTO role_permissions (role_id, tenant_id, area, access_level) VALUES (${q(role)}, ${tenant}, ${q(area)}, ${q(level)})
  ON CONFLICT (role_id, area) DO UPDATE SET access_level = excluded.access_level`);
try {
  setAccess("expenses", "view");
  setAccess("purchases", "none");
  const [l, t] = [await list(range, manager), await tiles(range, manager)];
  r.eq("M10-14", "without Purchases access: bills only, in list and tiles", [raw.bills, 0, 0], [l.total, t.purchases, Number(t.paidPurchases)]);
  r.eq("M10-15", "asking for purchases then finds nothing", 0, (await list(`${range}&type=purchase`, manager)).total);
} finally {
  setAccess("expenses", was.expenses);
  setAccess("purchases", was.purchases);
}

// --- Speed, asked one at a time ---
const slowest = async (path) => {
  const times = [];
  for (let i = 0; i < 12; i += 1) {
    const started = performance.now();
    const res = await owner.raw("GET", path);
    if (res.status !== 200) throw new Error(`${path}: ${res.status}`);
    times.push(performance.now() - started);
  }
  return Math.round(Math.max(...times));
};
const base = `storeId=${main}&from=2026-01-01&to=2026-12-31`;
for (const [step, what, path] of [
  ["M10-16", "first page", `/expenses?${base}`],
  ["M10-17", "last page", `/expenses?${base}&page=600`],
  ["M10-18", "search", `/expenses?${base}&q=payee 39`],
  ["M10-19", "tiles", `/expenses/summary?${base}`],
]) {
  const ms = await slowest(path);
  r.eq(step, `${what} under 500 ms, slowest of 12 was ${ms} ms`, true, ms < 500);
}
writeFileSync(new URL("../results/m10.json", import.meta.url), JSON.stringify(r.items, null, 2));
console.log(`\nM10 done: ${r.items.length} checks, ${r.items.filter((i) => i.verdict === "BUG").length} bugs`);
