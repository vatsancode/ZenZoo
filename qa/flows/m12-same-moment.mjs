// M12: money saved at the same moment. Sales, split payments, transfers, cancelled sales and
// expenses all change account balances; many at once used to block each other in the database and
// fail (docs/pos-crash-test-findings.md, problem 3). Every one must save, no two may deadlock, and
// each account must move by exactly the money that went through it.
import { writeFileSync } from "node:fs";
import { API_URL, newId } from "../lib/api.mjs";
import { seed, signedIn, Results } from "../lib/context.mjs";
import { bulkWrite, one, q, rows } from "../lib/db.mjs";

const r = new Results("m12");
const owner = await signedIn("owner");
const main = seed.stores.main;
const CASH = seed.methods["CASH@main"];
const UPI = seed.methods["UPI@global"];
const drawer = seed.accounts["cash-drawer@main"];
const upiAccount = one(`SELECT payment_account_id id FROM payment_methods WHERE id = ${q(UPI)}`).id;
const paise = (x) => Math.round(Number(x) * 100);
const rupees = (p) => (p / 100).toFixed(2);
const balance = (id) => paise(one(`SELECT balance FROM payment_accounts WHERE id = ${q(id)}`).balance);
const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

// Different products, because sales of the same product already take turns for its stock.
const skus = ["RICE1", "RICE5", "NB100", "PENB", "PENK", "MILK", "SUGAR", "SOAP"];
const variants = skus.map((sku) => seed.variants[sku]);
bulkWrite(`
  UPDATE variants SET status = 'active' WHERE id IN (${variants.map(q).join(",")});
  UPDATE sellables SET status = 'active' WHERE id IN (SELECT sellable_id FROM variants WHERE id IN (${variants.map(q).join(",")}));
  UPDATE payment_accounts SET balance = balance + 100000 WHERE id IN (${q(drawer)}, ${q(upiAccount)});
  INSERT INTO inventory_batches (tenant_id, store_id, variant_id, barcode, received_quantity, available_quantity, unit_cost)
    SELECT tenant_id, store_id, id, 'M12-' || uuidv7(), 1000, 1000, 1 FROM variants WHERE id IN (${variants.map(q).join(",")})`);
const priceOf = {};
for (const id of variants) {
  const preview = await owner.post("/till/preview", { storeId: main, lines: [{ variantId: id, quantity: 1 }] });
  priceOf[id] = paise(preview.total);
}

// Postgres updates its own counter up to a second late, so wait before reading it.
const deadlocks = async () => {
  await new Promise((resolve) => setTimeout(resolve, 1500));
  return one("SELECT deadlocks::int n FROM pg_stat_database WHERE datname = 'zenzoo_test'").n;
};

/** Runs all the jobs, `ROUNDS` times over, and checks nothing failed, deadlocked or went missing. */
const ROUNDS = 6;
async function together(id, what, jobs, expected) {
  const before = { deadlocks: await deadlocks(), drawer: balance(drawer), upi: balance(upiAccount) };
  const started = performance.now();
  const results = [];
  for (let round = 0; round < ROUNDS; round += 1)
    results.push(...(await Promise.all(jobs.map((job) => job(round)))));
  const ms = Math.round(performance.now() - started);
  const failed = results.filter((res) => res.status >= 300);
  if (failed[0]) console.log(`     first failure: ${failed[0].status} ${JSON.stringify(failed[0].body)}`);
  r.eq(`${id}a`, `${results.length} ${what}, ${jobs.length} at a time, in ${ms} ms; failures`, 0, failed.length);
  r.eq(`${id}b`, `${what}: database deadlocks`, 0, (await deadlocks()) - before.deadlocks);
  const [toDrawer, toUpi] = expected(results);
  r.eq(`${id}c`, `${what}: cash drawer moved by`, toDrawer, balance(drawer) - before.drawer);
  r.eq(`${id}d`, `${what}: UPI account moved by`, toUpi, balance(upiAccount) - before.upi);
  return results.map((res) => res.body);
}

const sell = (variantId, payments) =>
  owner.raw("POST", "/sales", {
    storeId: main,
    id: newId(),
    lines: [{ variantId, quantity: 1 }],
    expectedTotal: rupees(priceOf[variantId]),
    payments: payments.map(([paymentMethodId, p]) => ({ paymentMethodId, amount: rupees(p) })),
  });
const total = variants.reduce((sum, id) => sum + priceOf[id], 0);

// ---------- Cash sales in admin ----------
await together("M12-1", "cash sales", variants.map((id) => () => sell(id, [[CASH, priceOf[id]]])), () => [total * ROUNDS, 0]);

// ---------- Split payments, half of them entered the other way round ----------
{
  const split = variants.map((id, i) => () => {
    const parts = [[CASH, 100], [UPI, priceOf[id] - 100]];
    return sell(id, i % 2 ? parts.reverse() : parts);
  });
  const each = variants.length * ROUNDS;
  const sales = await together("M12-2", "split sales in opposite order", split, () => [each * 100, total * ROUNDS - each * 100]);
  const entered = sales.map((_, i) => (i % variants.length) % 2 ? "UPI,CASH" : "CASH,UPI");
  const shown = sales.map((sale) => sale.payments?.map((p) => p.paymentMethodCode).join(","));
  r.eq("M12-2e", "each sale lists its payments as they were entered; differences", 0, shown.filter((s, i) => s !== entered[i]).length);

  // ---------- Cancelling those, while others move money the opposite way ----------
  let next = 0;
  const cancel = Array.from({ length: 4 }, () => () =>
    owner.raw("POST", `/sales/${sales[next++].id}/void`, { storeId: main, reason: "m12" }));
  const move = (from, to) => () =>
    owner.raw("POST", "/account-transfers", { storeId: main, fromAccountId: from, toAccountId: to, amount: 5, date: today });
  await together("M12-3", "cancelled sales and opposite transfers", [...cancel, move(drawer, upiAccount), move(upiAccount, drawer), move(drawer, upiAccount), move(upiAccount, drawer)], () => {
    const gone = sales.slice(0, 4 * ROUNDS).reduce((sum, sale) => sum + paise(sale.total), 0);
    return [-4 * ROUNDS * 100, -(gone - 4 * ROUNDS * 100)];
  });
}

// ---------- Paid expenses switched from one account to the other, both ways ----------
{
  const categoryId = one(`SELECT id FROM expense_categories WHERE tenant_id = ${q(seed.tenantId)} LIMIT 1`).id;
  const bill = (accountId) => ({ date: today, payee: "M12", status: "paid", accountId, paidDate: today, categoryId, lines: [{ description: "M12", amount: 10 }] });
  const bills = [];
  for (let i = 0; i < 6; i += 1)
    bills.push((await owner.post("/expenses", { storeId: main, ...bill(i % 2 ? drawer : upiAccount) })).id);
  const swap = bills.map((id, i) => (round) => owner.raw("PUT", `/expenses/${id}`, bill((i + round) % 2 ? upiAccount : drawer)));
  await together("M12-4", "paid expenses switching account", swap, () => [0, 0]);
}

// ---------- Four tills uploading saved cash sales, with admin selling too ----------
{
  const member = one(`SELECT m.id FROM tenant_memberships m JOIN roles r ON r.id = m.role_id WHERE m.tenant_id = ${q(seed.tenantId)} AND r.is_owner_role LIMIT 1`).id;
  const itemOf = Object.fromEntries(rows(`SELECT id, sellable_id FROM variants WHERE id IN (${variants.map(q).join(",")})`).map((v) => [v.id, v.sellable_id]));
  const PER_BATCH = 5;
  const tills = [];
  for (let i = 0; i < 4; i += 1) {
    const dev = await owner.post("/pos-devices", { storeId: main, name: `M12 till ${i}` });
    const res = await fetch(`${API_URL}/pos/pair`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: dev.pairingCode, deviceKey: `qa-key-${newId().replace(/-/g, "")}` }) });
    const prefix = one(`SELECT receipt_prefix p FROM pos_devices WHERE id = ${q(dev.id)}`).p;
    tills.push({ id: dev.id, token: (await res.json()).accessToken, prefix, n: 0, variantId: variants[i] });
  }
  const upload = (till) => async () => {
    const price = priceOf[till.variantId];
    const sales = Array.from({ length: PER_BATCH }, () => ({
      version: 1, id: newId(), storeId: main, deviceId: till.id,
      receiptNumber: `${till.prefix}-${String((till.n += 1)).padStart(6, "0")}`,
      soldAt: new Date().toISOString(), cashier: { membershipId: member, name: "Qa" }, customer: null,
      lines: [{ itemId: itemOf[till.variantId], variantId: till.variantId, name: "M12", quantity: 1, unitPrice: price, gross: price, billShare: 0, net: price, note: "" }],
      billDiscount: null, subtotal: price, total: price,
      payments: [{ methodId: CASH, code: "CASH", name: "Cash", amount: price }], change: 0,
    }));
    const res = await fetch(`${API_URL}/pos/sales/batch`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${till.token}` }, body: JSON.stringify({ sales }) });
    const body = await res.json();
    return { status: res.ok && body.results.every((x) => x.result === "saved") ? 200 : 500, body };
  };
  const counter = variants.slice(4).map((id) => () => sell(id, [[CASH, priceOf[id]]]));
  const money = variants.reduce((sum, id, i) => sum + priceOf[id] * (i < 4 ? PER_BATCH : 1), 0) * ROUNDS;
  await together("M12-5", "till uploads and admin sales", [...tills.map(upload), ...counter], () => [money, 0]);
}

writeFileSync(new URL("../results/m12.json", import.meta.url), JSON.stringify(r.items, null, 1));
