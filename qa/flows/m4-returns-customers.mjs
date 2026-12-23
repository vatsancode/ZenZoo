// M4: admin sales -> returns (part, repeated, full; money / store credit / none), cancels, and
// customer dues (pay later, payments, store credit use). Every action checked against stock,
// accounts, customer ledger and the documented rules.
import { writeFileSync } from "node:fs";
import { newId } from "../lib/api.mjs";
import { seed, signedIn, Results } from "../lib/context.mjs";
import { rows, one, q } from "../lib/db.mjs";
import { rng } from "../lib/oracle.mjs";
import { databaseTieouts, printTieouts, t4Customers } from "../lib/tieouts.mjs";

const r = new Results("M4 returns and customers");
const owner = await signedIn("owner");
const main = seed.stores.main;
const V = seed.variants;
const M = seed.methods;
const A = seed.accounts;
const P = (x) => Math.round(Number(x) * 100);
const fmt = (p) => (p / 100).toFixed(2);
const rand = rng(777);
const stock = (sku) => Number(one(`SELECT coalesce(sum(available_quantity),0) s FROM inventory_batches WHERE variant_id = ${q(V[sku])}`).s);
const bal = (acct) => P(one(`SELECT balance FROM payment_accounts WHERE id = ${q(A[acct] ?? acct)}`).balance);
const cbal = (cid) => P(one(`SELECT coalesce(sum(amount),0) s FROM customer_credit_ledger WHERE customer_id = ${q(cid)}`).s);
const refused = (id, what, res) =>
  res.status >= 400 ? r.pass(id, `${what}: refused (${res.body?.error})`) : r.bug(id, what, "refused", `${res.status} ${JSON.stringify(res.body).slice(0, 160)}`);
const ok = (id, what, res) => (res.status < 300 ? (r.pass(id, what), true) : (r.bug(id, what, "accepted", `${res.status} ${JSON.stringify(res.body).slice(0, 220)}`), false));

/** Value of `k` more units of a line, given `prev` already returned (cumulative half-up). */
const share = (lineTotalP, qty, prev, k) => {
  const at = (n) => Math.floor((2 * lineTotalP * n + qty) / (2 * qty));
  return at(prev + k) - at(prev);
};

// Amounts given to makeSale (payments, onAccount, storeCredit) are in paise.
async function makeSale(lines, opts = {}) {
  const body = { storeId: main, lines, ...(opts.billDiscount ? { billDiscount: opts.billDiscount } : {}) };
  const p = await owner.raw("POST", "/till/preview", body);
  const total = P(p.body.total);
  let payments = opts.payments;
  if (!payments) payments = total > 0 ? [[M["CASH@main"], total]] : [];
  if (typeof payments === "function") payments = payments(total);
  const res = await owner.raw("POST", "/sales", {
    ...body,
    id: newId(),
    expectedTotal: fmt(total),
    ...(opts.customerId ? { customerId: opts.customerId } : {}),
    ...(opts.onAccount ? { onAccountAmount: fmt(typeof opts.onAccount === "function" ? opts.onAccount(total) : opts.onAccount) } : {}),
    ...(opts.storeCredit ? { storeCreditAmount: fmt(opts.storeCredit) } : {}),
    payments: payments.map(([m, a]) => ({ paymentMethodId: m, amount: fmt(a) })),
  });
  if (res.status !== 201) throw new Error(`sale failed: ${JSON.stringify(res.body)}`);
  const items = rows(`SELECT i.id, v.sku, i.quantity::float q, i.line_total::text lt, i.tax_amount::text tx FROM sale_items i JOIN variants v ON v.id = i.variant_id WHERE i.sale_id = ${q(res.body.id)} ORDER BY i.id`);
  return { id: res.body.id, total, items, number: res.body.number };
}
const ret = (saleId, items, refund, extra = {}) =>
  owner.raw("POST", `/sales/${saleId}/returns`, { storeId: main, id: newId(), reason: "Customer changed mind", items, refund, ...extra });

// ---------- Set-up: money in the shared Main account (for UPI refunds) and milk on the shelf ----------
{
  const t = await owner.raw("POST", "/account-transfers", { storeId: main, fromAccountId: seed.bankAccountId, toAccountId: A["main@global"], amount: 3000, date: "2026-12-12", note: "float for refunds" });
  r.eq("M4-SETUP1", "moved 3000 from QA Bank into Main account", true, t.status < 300);
  const add = await owner.raw("POST", `/variants/${V.MILK}/movements`, { batchId: null, action: "add", quantity: 60, unitCost: 26, note: "restock" });
  r.eq("M4-SETUP2", "60 milk added", true, add.status < 300);
  for (const [sku, n] of [["RICE5", 30], ["PENK", 50], ["NB100", 30]]) await owner.raw("POST", `/variants/${V[sku]}/movements`, { batchId: null, action: "add", quantity: n, unitCost: 20, note: "restock" });
  // With an empty account a money refund is refused (without confirmation; the web app asks, then re-sends with X-Allow-Negative).
  const empty = await owner.raw("POST", "/accounts", { storeId: main, name: "Empty Wallet", code: "empty-wallet", openingBalance: 0, scope: "global" });
  const wallet = await owner.raw("POST", "/payment-methods", { storeId: main, name: "Wallet", accountId: empty.body?.id });
  const s = await makeSale([{ variantId: V.PENB, quantity: 1 }]);
  refused("M4-SETUP3", "refund through a method whose account is empty", await ret(s.id, [{ saleItemId: s.items[0].id, quantity: 1 }], { mode: "money", paymentMethodId: wallet.body?.id }));
}

// ---------- R1: a matrix of sales x return kinds ----------
// Sales mix GST on top / included / 0%, line + bill discounts, odd quantities; returns are part,
// repeated and full, refunded by money (cash or UPI), store credit, or nothing.
const kinds = ["money-cash", "money-upi", "credit", "none", "money-part-amount"];
let n = 0;
for (let i = 0; i < 15; i++) {
  const customerId = rand() < 0.6 ? Object.values(seed.customers)[i % 3] : undefined;
  const sale = await makeSale(
    [
      { variantId: V.PENB, quantity: 3, discount: { type: "amount", value: 1 } },
      { variantId: V.NB100, quantity: 2 },
      { variantId: V.MILK, quantity: 1 },
    ],
    { billDiscount: i % 2 ? { type: "percent", value: 7.5 } : undefined, customerId },
  );
  // Return the pens one at a time (3 returns), then the notebooks together.
  const pen = sale.items[0];
  let pensBack = 0;
  for (let k = 0; k < 3; k++) {
    let kind = kinds[(i + k) % kinds.length];
    if (kind === "credit" && !customerId) kind = "money-cash";
    const value = share(P(pen.lt), pen.q, pensBack, 1);
    const refund =
      kind === "money-cash" ? { mode: "money", paymentMethodId: M["CASH@main"] }
      : kind === "money-upi" ? { mode: "money", paymentMethodId: M["UPI@global"] }
      : kind === "credit" ? { mode: "credit" }
      : kind === "none" ? { mode: "none" }
      : { mode: "money", paymentMethodId: M["CASH@main"], amount: fmt(Math.max(1, value - 50)) };
    const refundP = kind === "none" ? 0 : kind === "money-part-amount" ? Math.max(1, value - 50) : value;
    const s0 = stock("PENB");
    const cash0 = bal("cash-drawer@main");
    const upi0 = bal("main@global");
    const c0 = customerId ? cbal(customerId) : 0;
    const res = await ret(sale.id, [{ saleItemId: pen.id, quantity: 1 }], refund);
    n++;
    const id = `M4-R1.${i + 1}.${k + 1} ${kind}${customerId ? " cust" : ""}`;
    if (!ok(id, `return 1 of 3 pens (${fmt(value)} worth)`, res)) continue;
    pensBack++;
    const rr = one(`SELECT value_amount::text v, refund_amount::text a, status FROM sale_returns WHERE sale_id = ${q(sale.id)} ORDER BY created_at DESC LIMIT 1`);
    const problems = [];
    if (P(rr.v) !== value) problems.push(`value ${rr.v} vs ${fmt(value)}`);
    if (P(rr.a) !== refundP) problems.push(`refund ${rr.a} vs ${fmt(refundP)}`);
    if (stock("PENB") !== s0 + 1) problems.push(`stock ${stock("PENB")} vs ${s0 + 1}`);
    const dCash = cash0 - bal("cash-drawer@main");
    const dUpi = upi0 - bal("main@global");
    const wantCash = kind === "money-cash" || kind === "money-part-amount" ? refundP : 0;
    const wantUpi = kind === "money-upi" ? refundP : 0;
    if (dCash !== wantCash) problems.push(`cash drawer down ${fmt(dCash)} vs ${fmt(wantCash)}`);
    if (dUpi !== wantUpi) problems.push(`main account down ${fmt(dUpi)} vs ${fmt(wantUpi)}`);
    if (customerId) {
      const dc = c0 - cbal(customerId);
      const wantC = kind === "credit" ? refundP : 0;
      if (dc !== wantC) problems.push(`customer balance moved ${fmt(dc)} vs ${fmt(wantC)}`);
    }
    if (problems.length) r.bug(id, "return effects", "as rules", problems.join("; "));
  }
  // The three single returns add up to exactly the pen line's total.
  const sumBack = P(one(`SELECT coalesce(sum(sri.value_amount),0) s FROM sale_return_items sri JOIN sale_item_batches sib ON sib.id = sri.sale_item_batch_id WHERE sib.sale_item_id = ${q(pen.id)}`).s ?? 0);
  if (pensBack === 3 && sumBack && sumBack !== P(pen.lt)) r.bug(`M4-R1.${i + 1} sum`, "3 single returns add to the line total", pen.lt, fmt(sumBack));
  if (pensBack === 3) refused(`M4-R1.${i + 1}.4`, "returning a 4th pen of 3", await ret(sale.id, [{ saleItemId: pen.id, quantity: 1 }], { mode: "none" }));
  refused(`M4-R1.${i + 1}.5`, "cancelling a sale that has returns", await owner.raw("POST", `/sales/${sale.id}/void`, { storeId: main, reason: "test" }));
}
r.info("M4-R1", `${n} returns across 15 sales`);

// ---------- R2: refund larger than value; zero; listing an item twice ----------
{
  const s = await makeSale([{ variantId: V.BIS, quantity: 2 }]);
  refused("M4-R2a", "refund more than the goods are worth", await ret(s.id, [{ saleItemId: s.items[0].id, quantity: 1 }], { mode: "money", paymentMethodId: M["CASH@main"], amount: "100.00" }));
  refused("M4-R2b", "same line listed twice in one return", await ret(s.id, [{ saleItemId: s.items[0].id, quantity: 1 }, { saleItemId: s.items[0].id, quantity: 1 }], { mode: "none" }));
  refused("M4-R2c", "store credit refund on a walk-in sale", await ret(s.id, [{ saleItemId: s.items[0].id, quantity: 1 }], { mode: "credit" }));
  refused("M4-R2d", "a return with no reason", await ret(s.id, [{ saleItemId: s.items[0].id, quantity: 1 }], { mode: "none" }, { reason: "" }));
  // Same return sent twice (double click): one return.
  const rid = newId();
  const body = { storeId: main, id: rid, reason: "x", items: [{ saleItemId: s.items[0].id, quantity: 1 }], refund: { mode: "money", paymentMethodId: M["CASH@main"] } };
  const s0 = stock("BIS");
  const [a, b] = await Promise.all([owner.raw("POST", `/sales/${s.id}/returns`, body), owner.raw("POST", `/sales/${s.id}/returns`, body)]);
  r.eq("M4-R2e", "same return sent twice at once: one return, stock +1 once", [1, s0 + 1], [Number(one(`SELECT count(*) c FROM sale_returns WHERE id = ${q(rid)}`).c), stock("BIS")]);
  r.info("M4-R2e2", `statuses of the two copies: ${a.status}, ${b.status}`);
}

// ---------- R3: made-to-order can't be returned; cancel the whole sale instead ----------
{
  const wrap = one(`SELECT v.id FROM variants v JOIN sellables s ON s.id = v.sellable_id WHERE s.name = 'Gift wrap'`)?.id;
  if (wrap) {
    const s = await makeSale([{ variantId: wrap, quantity: 1 }, { variantId: V.MILK, quantity: 1 }]);
    refused("M4-R3a", "returning a made-to-order item", await ret(s.id, [{ saleItemId: s.items[0].id, quantity: 1 }], { mode: "none" }));
    ok("M4-R3b", "returning the milk on the same sale works", await ret(s.id, [{ saleItemId: s.items[1].id, quantity: 1 }], { mode: "none" }));
  } else r.info("M4-R3", "no made-to-order item (run M2 first)");
}

// ---------- V: cancels ----------
{
  // Split payment + pay later: everything reverses.
  const cust = seed.customers.ravi;
  const c0 = cbal(cust);
  const cash0 = bal("cash-drawer@main");
  const main0 = bal("main@global");
  const s0 = { RICE5: stock("RICE5"), PENK: stock("PENK") };
  const s = await makeSale([{ variantId: V.RICE5, quantity: 1 }, { variantId: V.PENK, quantity: 4 }], {
    customerId: cust,
    onAccount: 10000,
    payments: (t) => [[M["CASH@main"], 15000], [M["CARD@global"], t - 25000]],
  });
  const mid = [bal("cash-drawer@main") - cash0, bal("main@global") - main0, cbal(cust) - c0];
  r.eq("M4-V1a", "split sale: 150 cash, rest card, 100 on account", [15000, s.total - 25000, 10000], mid);
  ok("M4-V1b", "cancel the sale", await owner.raw("POST", `/sales/${s.id}/void`, { storeId: main, reason: "wrong bill" }));
  r.eq("M4-V1c", "after cancel: drawer, card account, customer and stock back where they were", [cash0, main0, c0, s0.RICE5, s0.PENK], [bal("cash-drawer@main"), bal("main@global"), cbal(cust), stock("RICE5"), stock("PENK")]);
  const again = await owner.raw("POST", `/sales/${s.id}/void`, { storeId: main, reason: "again" });
  r.eq("M4-V1d", "cancelling twice is harmless and changes nothing more", [true, cash0], [again.status < 300, bal("cash-drawer@main")]);
  refused("M4-V1e", "a return on a cancelled sale", await ret(s.id, [{ saleItemId: s.items[0].id, quantity: 1 }], { mode: "none" }));
  refused("M4-V1f", "cancel with no reason", await owner.raw("POST", `/sales/${(await makeSale([{ variantId: V.MILK, quantity: 1 }])).id}/void`, { storeId: main, reason: "" }));
  const status = one(`SELECT status, sale_number FROM sales WHERE id = ${q(s.id)}`);
  r.eq("M4-V1g", "cancelled sale keeps its receipt number, marked voided", ["voided", s.number], [status.status, status.sale_number]);
}

// ---------- C: customer dues and store credit ----------
{
  const cust = (await owner.post("/customers", { name: "Dues Test", phone: "9840000299" })).id;
  const cash0 = bal("cash-drawer@main");
  // 1. Pay-later sale: 2 x Rice 5 kg = 609.00, 109 cash now, 500 later.
  const s1 = await makeSale([{ variantId: V.RICE5, quantity: 2 }], { customerId: cust, onAccount: 50000, payments: (t) => [[M["CASH@main"], t - 50000]] });
  r.eq("M4-C1", "customer owes 500 after a pay-later sale", "500.00", fmt(cbal(cust)));
  // 2. Part payment by UPI.
  ok("M4-C2", "customer pays 200 by UPI", await owner.raw("POST", `/customers/${cust}/payments`, { storeId: main, amount: "200", paymentMethodId: M["UPI@global"] }));
  r.eq("M4-C2b", "owes 300", "300.00", fmt(cbal(cust)));
  // 3. Over-payment without saying "keep as credit" is refused; with it, credit is held.
  refused("M4-C3", "paying 500 when 300 is owed (no keep-as-credit)", await owner.raw("POST", `/customers/${cust}/payments`, { storeId: main, amount: "500", paymentMethodId: M["CASH@main"] }));
  ok("M4-C3b", "paying 500 with keep-extra-as-credit", await owner.raw("POST", `/customers/${cust}/payments`, { storeId: main, amount: "500", paymentMethodId: M["CASH@main"], keepExtraAsCredit: true }));
  r.eq("M4-C3c", "now holds 200 store credit (balance -200)", "-200.00", fmt(cbal(cust)));
  // 4. Pay later while holding credit is refused; using more credit than held refused; using credit works.
  refused("M4-C4a", "putting a bill on account while the customer holds credit", await owner.raw("POST", "/sales", { storeId: main, id: newId(), customerId: cust, lines: [{ variantId: V.MILK, quantity: 1 }], expectedTotal: "30.00", onAccountAmount: "30.00", payments: [] }));
  refused("M4-C4b", "using 250 store credit when 200 is held", await owner.raw("POST", "/sales", { storeId: main, id: newId(), customerId: cust, lines: [{ variantId: V.RICE5, quantity: 1 }], expectedTotal: "304.50", storeCreditAmount: "250.00", payments: [{ paymentMethodId: M["CASH@main"], amount: "54.50" }] }));
  ok("M4-C4c", "Rice 5 kg 304.50 paid with 200 credit + 104.50 cash", await owner.raw("POST", "/sales", { storeId: main, id: newId(), customerId: cust, lines: [{ variantId: V.RICE5, quantity: 1 }], expectedTotal: "304.50", storeCreditAmount: "200.00", payments: [{ paymentMethodId: M["CASH@main"], amount: "104.50" }] }));
  r.eq("M4-C4d", "credit used up (balance 0)", "0.00", fmt(cbal(cust)));
  // 5. Two store-credit sales at the same moment can't both spend the same credit.
  await owner.raw("POST", `/customers/${cust}/payments`, { storeId: main, amount: "100", paymentMethodId: M["CASH@main"], keepExtraAsCredit: true });
  const spend = () => owner.raw("POST", "/sales", { storeId: main, id: newId(), customerId: cust, lines: [{ variantId: V.MILK, quantity: 2 }], expectedTotal: "60.00", storeCreditAmount: "60.00", payments: [] });
  const [x, y] = await Promise.all([spend(), spend()]);
  r.eq("M4-C5", "100 credit, two 60 credit sales at once: only one goes through", [1, "-40.00"], [[x, y].filter((z) => z.status === 201).length, fmt(cbal(cust))]);
  // 6. Return on a pay-later sale refunded as store credit reduces what they owe.
  const cust2 = (await owner.post("/customers", { name: "Dues Test 2", phone: "9840000298" })).id;
  r.pass("M4-C5b", "pay later refused while the customer still holds credit (checked by the sale above)");
  const s6 = await makeSale([{ variantId: V.NB100, quantity: 3 }], { customerId: cust2, onAccount: (t) => t, payments: [] });
  const owe6 = cbal(cust2);
  ok("M4-C6", "return 1 notebook from a pay-later sale as credit", await ret(s6.id, [{ saleItemId: s6.items[0].id, quantity: 1 }], { mode: "credit" }));
  r.eq("M4-C6b", "what they owe drops by one notebook (40.00)", fmt(owe6 - 4000), fmt(cbal(cust2)));
  // 7. Customer page and statement agree with the ledger.
  const c = await owner.get(`/customers/${cust}`);
  const st = await owner.get(`/customers/${cust}/statement`);
  const stRows = Array.isArray(st) ? st : st.rows ?? st.entries ?? [];
  const last = stRows.length ? stRows[stRows.length - 1] : null;
  r.info("M4-C7", `customer page balance ${c.balance ?? JSON.stringify(c).slice(0, 80)}; statement rows ${stRows.length}; statement keys ${Object.keys(st).join(",")}; last row ${JSON.stringify(last)?.slice(0, 160)}`);
  r.eq("M4-C7b", "customer page balance = ledger", fmt(cbal(cust)), c.balance !== undefined ? fmt(P(c.balance)) : "missing");
  // 8. Customer payment into an account: the drawer got 109 (sale) + 500 + 100 + 104.50 cash.
  r.eq("M4-C8", "cash drawer up by every cash amount in this block", fmt(10900 + 50000 + 10000 + 10450), fmt(bal("cash-drawer@main") - cash0));
}

printTieouts([...databaseTieouts(seed.tenantId), await t4Customers(owner, seed.tenantId, Object.values(seed.customers))]);
writeFileSync(new URL("../results/m4.json", import.meta.url), JSON.stringify(r.items, null, 2));
console.log(`\nM4 done: ${r.items.length} checks, ${r.items.filter((i) => i.verdict === "BUG").length} bugs`);
