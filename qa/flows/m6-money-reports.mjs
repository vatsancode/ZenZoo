// M6: expenses (paid, pending, pay, edit, delete), transfers, the account ledger, and the two
// reports people read: the dashboard and the monthly GST report. Report figures are compared with
// sums worked out independently from the database rows.
import { writeFileSync } from "node:fs";
import { API_URL, newId } from "../lib/api.mjs";
import { seed, signedIn, Results } from "../lib/context.mjs";
import { rows, one, q } from "../lib/db.mjs";
import { priceBill } from "../lib/oracle.mjs";
import { databaseTieouts, printTieouts } from "../lib/tieouts.mjs";

const r = new Results("M6 money and reports");
const owner = await signedIn("owner");
const main = seed.stores.main;
const branch = seed.stores.branch;
const V = seed.variants;
const M = seed.methods;
const A = seed.accounts;
const P = (x) => Math.round(Number(x) * 100);
const fmt = (p) => (p / 100).toFixed(2);
const bal = (k) => P(one(`SELECT balance FROM payment_accounts WHERE id = ${q(A[k] ?? k)}`).balance);
const refused = (id, what, res) =>
  res.status >= 400 ? r.pass(id, `${what}: refused (${res.body?.error})`) : r.bug(id, what, "refused", `${res.status} ${JSON.stringify(res.body).slice(0, 160)}`);
const ok = (id, what, cond, actual) => (cond ? r.pass(id, what) : r.bug(id, what, "as described", actual));
const cat = () => one(`SELECT id FROM expense_categories WHERE tenant_id = ${q(seed.tenantId)} ORDER BY name LIMIT 1`).id;
const cats = rows(`SELECT id, name FROM expense_categories WHERE tenant_id = ${q(seed.tenantId)}`);
r.info("M6-SETUP", `expense categories: ${cats.map((c) => `${c.name}`).join(", ")}`);
const mainCat = cat(main);
const brCat = cat(branch);

// ---------- E: expenses ----------
{
  const cash0 = bal("cash-drawer@main");
  const e1 = await owner.raw("POST", "/expenses", { storeId: main, date: "2026-12-10", payee: "Landlord", status: "paid", accountId: A["cash-drawer@main"], paidDate: "2026-12-10", lines: [{ description: "Rent share", categoryId: mainCat, amount: 1000 }, { description: "Tea", categoryId: mainCat, amount: 150.5 }] });
  ok("M6-E1", "paid expense with 2 lines: drawer down 1150.50", e1.status === 201 && cash0 - bal("cash-drawer@main") === 115050, `${e1.status} ${JSON.stringify(e1.body).slice(0, 120)} drawer -${fmt(cash0 - bal("cash-drawer@main"))}`);
  const bank0 = bal(seed.bankAccountId);
  const e2 = await owner.raw("POST", "/expenses", { storeId: main, date: "2026-12-11", payee: "Electricity", status: "pending", dueDate: "2026-12-20", lines: [{ categoryId: mainCat, amount: 800 }] });
  ok("M6-E2", "pending expense: no money moves", e2.status === 201 && bal(seed.bankAccountId) === bank0, e2.status);
  ok("M6-E3", "pay the pending bill from QA Bank: bank down 800", (await owner.raw("PUT", `/expenses/${e2.body.id}/pay`, { accountId: seed.bankAccountId, paidDate: "2026-12-12" })).status < 300 && bank0 - bal(seed.bankAccountId) === 80000, fmt(bank0 - bal(seed.bankAccountId)));
  refused("M6-E4", "paying the same bill twice", await owner.raw("PUT", `/expenses/${e2.body.id}/pay`, { accountId: seed.bankAccountId, paidDate: "2026-12-12" }));
  // Edit a paid bill: 1150.50 -> 900, and switch it to QA Bank.
  const c1 = bal("cash-drawer@main");
  const b1 = bal(seed.bankAccountId);
  const ed = await owner.raw("PUT", `/expenses/${e1.body.id}`, { date: "2026-12-10", payee: "Landlord", status: "paid", accountId: seed.bankAccountId, paidDate: "2026-12-10", lines: [{ description: "Rent share", categoryId: mainCat, amount: 900 }] });
  ok("M6-E5", "edit a paid bill to 900 and pay it from QA Bank: drawer gets 1150.50 back, bank pays 900", ed.status < 300 && bal("cash-drawer@main") - c1 === 115050 && b1 - bal(seed.bankAccountId) === 90000, `${ed.status} drawer +${fmt(bal("cash-drawer@main") - c1)} bank -${fmt(b1 - bal(seed.bankAccountId))}`);
  // Put it back to pending.
  const b2 = bal(seed.bankAccountId);
  const pend = await owner.raw("PUT", `/expenses/${e1.body.id}`, { date: "2026-12-10", payee: "Landlord", status: "pending", lines: [{ description: "Rent share", categoryId: mainCat, amount: 900 }] });
  ok("M6-E6", "paid bill put back to pending: the 900 returns to QA Bank", pend.status < 300 && bal(seed.bankAccountId) - b2 === 90000, `${pend.status} ${fmt(bal(seed.bankAccountId) - b2)}`);
  // Delete a paid bill.
  const e3 = (await owner.raw("POST", "/expenses", { storeId: main, date: "2026-12-12", status: "paid", accountId: A["cash-drawer@main"], paidDate: "2026-12-12", lines: [{ categoryId: mainCat, amount: 77 }] })).body;
  const c3 = bal("cash-drawer@main");
  ok("M6-E7", "deleting a paid 77 bill puts 77 back in the drawer", (await owner.raw("DELETE", `/expenses/${e3.id}`)).status < 300 && bal("cash-drawer@main") - c3 === 7700, fmt(bal("cash-drawer@main") - c3));
  refused("M6-E8", "a paid expense larger than the drawer holds", await owner.raw("POST", "/expenses", { storeId: main, date: "2026-12-12", status: "paid", accountId: A["cash-drawer@main"], paidDate: "2026-12-12", lines: [{ categoryId: mainCat, amount: 9999999 }] }));
  refused("M6-E9", "an expense line of 0", await owner.raw("POST", "/expenses", { storeId: main, date: "2026-12-12", status: "pending", lines: [{ categoryId: mainCat, amount: 0 }] }));
  refused("M6-E10", "a negative expense line", await owner.raw("POST", "/expenses", { storeId: main, date: "2026-12-12", status: "pending", lines: [{ categoryId: mainCat, amount: -50 }] }));
  const cross = await owner.raw("POST", "/expenses", { storeId: main, date: "2026-12-12", status: "paid", accountId: A["cash-drawer@branch"], paidDate: "2026-12-12", lines: [{ categoryId: mainCat, amount: 10 }] });
  if (cross.status < 300) r.bug("M6-E11", "a Main expense paid from Branch's cash drawer", "refused", "accepted");
  else r.pass("M6-E11", `a Main expense paid from Branch's drawer: refused (${cross.body?.error})`);
  refused("M6-E12", "a paid expense with no account", await owner.raw("POST", "/expenses", { storeId: main, date: "2026-12-12", status: "paid", paidDate: "2026-12-12", lines: [{ categoryId: mainCat, amount: 10 }] }));
}

// ---------- T: transfers ----------
{
  const c0 = bal("cash-drawer@main");
  const b0 = bal(seed.bankAccountId);
  ok("M6-T1", "bank the day's cash: 500 from Main drawer to QA Bank", (await owner.raw("POST", "/account-transfers", { storeId: main, fromAccountId: A["cash-drawer@main"], toAccountId: seed.bankAccountId, amount: 500, date: "2026-12-12" })).status < 300 && c0 - bal("cash-drawer@main") === 50000 && bal(seed.bankAccountId) - b0 === 50000, "");
  refused("M6-T2", "transfer more than the drawer holds", await owner.raw("POST", "/account-transfers", { storeId: main, fromAccountId: A["cash-drawer@main"], toAccountId: seed.bankAccountId, amount: 99999999, date: "2026-12-12" }));
  refused("M6-T3", "transfer to the same account", await owner.raw("POST", "/account-transfers", { storeId: main, fromAccountId: seed.bankAccountId, toAccountId: seed.bankAccountId, amount: 1, date: "2026-12-12" }));
  refused("M6-T4", "transfer of 0", await owner.raw("POST", "/account-transfers", { storeId: main, fromAccountId: seed.bankAccountId, toAccountId: A["cash-drawer@main"], amount: 0, date: "2026-12-12" }));
  const x = await owner.raw("POST", "/account-transfers", { storeId: main, fromAccountId: A["cash-drawer@branch"], toAccountId: A["cash-drawer@main"], amount: 1, date: "2026-12-12" });
  r.info("M6-T5", `from Main, moving money out of Branch's drawer into Main's: ${x.status} ${x.body?.error ?? "accepted"}`);
  // Two transfers that together exceed the balance, at the same moment.
  const tmp = (await owner.raw("POST", "/accounts", { storeId: main, name: "Petty", code: "petty", openingBalance: 0, scope: "global" })).body;
  await owner.raw("POST", "/account-transfers", { storeId: main, fromAccountId: seed.bankAccountId, toAccountId: tmp.id, amount: 100, date: "2026-12-12" });
  const go = () => owner.raw("POST", "/account-transfers", { storeId: main, fromAccountId: tmp.id, toAccountId: seed.bankAccountId, amount: 70, date: "2026-12-12" });
  const [a, b] = await Promise.all([go(), go()]);
  ok("M6-T6", "Petty holds 100; two 70 transfers at once: only one goes, balance 30", [a, b].filter((z) => z.status < 300).length === 1 && bal(tmp.id) === 3000, `${a.status}/${b.status} balance ${fmt(bal(tmp.id))}`);
}

// ---------- L: account ledger page agrees with the account ----------
{
  const page = await owner.get(`/account-ledger?storeId=${main}&accountId=${A["cash-drawer@main"]}&pageSize=200`);
  const list = page.rows ?? page.entries ?? page.items ?? [];
  const total = page.total ?? page.count ?? list.length;
  const dbCount = Number(one(`SELECT count(*) c FROM account_ledger WHERE account_id = ${q(A["cash-drawer@main"])}`).c);
  r.info("M6-L1", `ledger page keys: ${Object.keys(page).join(",")}; rows ${list.length}; total ${total}; database rows ${dbCount}`);
  ok("M6-L2", "ledger lists every movement of the Main drawer", Number(total) === dbCount, `${total} vs ${dbCount}`);
  const top = list[0];
  if (top) r.info("M6-L3", `newest ledger row: ${JSON.stringify(top).slice(0, 220)}`);
}

// ---------- D: dashboard on a controlled day (Branch, 2 Dec) built from back-dated till sales ----------
// The Branch store has GST off, so profit = money kept - cost of goods that stayed sold.
const dev = await owner.post("/pos-devices", { storeId: branch, name: "QA Till Branch 2" });
const key = `qa-key-${newId().replace(/-/g, "")}`;
const paired = await (await fetch(`${API_URL}/pos/pair`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: dev.pairingCode, deviceKey: key }) })).json();
const prefix = one(`SELECT receipt_prefix FROM pos_devices WHERE id = ${q(dev.id)}`).receipt_prefix;
const cashierId = one(`SELECT m.id FROM tenant_memberships m JOIN roles r ON r.id = m.role_id WHERE m.tenant_id = ${q(seed.tenantId)} AND r.is_owner_role`).id;
let n = 0;
function tillSale(lines, soldAt, billDiscount) {
  const priced = priceBill(lines.map((l) => ({ quantity: l.qty, price: l.price })), billDiscount);
  const total = priced.lines.reduce((a, l) => a + l.net, 0);
  n += 1;
  return {
    version: 1, id: newId(), storeId: branch, deviceId: dev.id, receiptNumber: `${prefix}-${String(500 + n).padStart(6, "0")}`, soldAt,
    cashier: { membershipId: cashierId, name: "Owner" }, customer: null,
    lines: lines.map((l, i) => ({ itemId: one(`SELECT sellable_id FROM variants WHERE id = ${q(V[l.sku])}`).sellable_id, variantId: V[l.sku], name: l.sku, quantity: l.qty, unitPrice: P(l.price), gross: priced.lines[i].gross, billShare: priced.lines[i].billShare, net: priced.lines[i].net, note: "" })),
    billDiscount: billDiscount ? { ...billDiscount, value: Number(billDiscount.value), amount: priced.lines.reduce((a, l) => a + l.billShare, 0) } : null,
    subtotal: priced.lines.reduce((a, l) => a + l.gross, 0), total,
    payments: [{ methodId: M["CASH@branch"], code: "CASH", name: "Cash", amount: total }], change: 0,
  };
}
const day = "2026-12-02";
const daySales = [
  tillSale([{ sku: "BRRICE1", qty: 2, price: 62 }, { sku: "BRPEN", qty: 5, price: 10 }], "2026-12-02T04:30:00.000Z"),
  tillSale([{ sku: "BRNB", qty: 3, price: 40 }], "2026-12-02T09:00:00.000Z", { type: "amount", value: "6.00" }),
  tillSale([{ sku: "BRPEN", qty: 10, price: 10 }, { sku: "BRNB", qty: 1, price: 40 }], "2026-12-02T15:00:00.000Z", { type: "percent", value: 10 }),
  // 20:00 UTC on 2 Dec is 01:30 on 3 Dec in India: belongs to 3 Dec.
  tillSale([{ sku: "BRRICE1", qty: 1, price: 62 }], "2026-12-02T20:00:00.000Z"),
  // 19:00 UTC on 1 Dec is 00:30 on 2 Dec in India: belongs to 2 Dec.
  tillSale([{ sku: "BRPEN", qty: 2, price: 10 }], "2026-12-01T19:00:00.000Z"),
];
const up = await (await fetch(`${API_URL}/pos/sales/batch`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${paired.accessToken}` }, body: JSON.stringify({ sales: daySales }) })).json();
ok("M6-D0", "5 back-dated Branch till sales saved", up.results?.every((x) => x.result === "saved"), JSON.stringify(up.results).slice(0, 300));
// A part return (money) on the second sale, a cancel of the third, and a 2 Dec Branch expense.
const s2item = one(`SELECT id FROM sale_items WHERE sale_id = ${q(daySales[1].id)}`).id;
await owner.raw("POST", `/sales/${daySales[1].id}/returns`, { storeId: branch, id: newId(), reason: "torn", items: [{ saleItemId: s2item, quantity: 1 }], refund: { mode: "money", paymentMethodId: M["CASH@branch"] } });
await owner.raw("POST", `/sales/${daySales[2].id}/void`, { storeId: branch, reason: "test" });
await owner.raw("POST", "/expenses", { storeId: branch, date: day, status: "pending", lines: [{ categoryId: brCat, amount: 250 }, { categoryId: brCat, amount: 49.5 }] });
{
  const d = await owner.get(`/dashboard?storeId=${branch}&from=${day}&to=${day}&timeZone=Asia/Kolkata`);
  // Independent: completed sales whose India day is 2 Dec.
  const sales = rows(`SELECT s.id, s.total_amount::text tot,
      coalesce((SELECT sum(refund_amount) FROM sale_returns x WHERE x.sale_id = s.id AND x.status = 'completed'),0)::text refunded
    FROM sales s WHERE s.store_id = ${q(branch)} AND s.status = 'completed' AND (s.sold_at AT TIME ZONE 'Asia/Kolkata')::date = '${day}'`);
  const revenue = sales.reduce((a, s) => a + P(s.tot) - P(s.refunded), 0);
  // Cost of goods that stayed sold: per line, batch cost x (sold - returned) / sold.
  const lines = rows(`SELECT i.id, i.quantity::float q,
      coalesce((SELECT sum(round(b.quantity * ib.unit_cost, 2)) FROM sale_item_batches b JOIN inventory_batches ib ON ib.id = b.batch_id WHERE b.sale_item_id = i.id),0)::float cost,
      coalesce((SELECT sum(ri.quantity) FROM sale_return_items ri JOIN sale_returns x ON x.id = ri.sale_return_id WHERE ri.sale_item_id = i.id AND x.status='completed'),0)::float back
    FROM sale_items i WHERE i.sale_id IN (${sales.map((s) => q(s.id)).join(",")})`);
  const cost = lines.reduce((a, l) => a + (l.cost * 100 * (l.q - l.back)) / l.q, 0);
  const profit = Math.round(revenue - cost);
  r.eq("M6-D1", "Branch, 2 Dec (India time): orders, revenue, profit, expenses, net", [3, fmt(revenue), fmt(profit), "299.50", fmt(profit - 29950)], [d.totals.orders, d.totals.revenue.toFixed(2), d.totals.profit.toFixed(2), d.totals.expenses.toFixed(2), d.totals.net.toFixed(2)]);
  r.info("M6-D1b", `expected 3 orders = 00:30 IST sale + 2 sales of the day (the cancelled one and the 01:30-next-day one left out); revenue ${fmt(revenue)}`);
  const d3 = await owner.get(`/dashboard?storeId=${branch}&from=2026-12-03&to=2026-12-03&timeZone=Asia/Kolkata`);
  ok("M6-D2", "the 01:30 IST sale counts on 3 Dec", d3.totals.orders >= 1 && d3.series.find((p) => p.date === "2026-12-03")?.orders >= 1, JSON.stringify(d3.totals));
  r.eq("M6-D3", "previous period shown for 1 Dec", "2026-12-01", d.previousRange.from);
  const accts = d.accounts.map((a) => a.name);
  r.info("M6-D4", `accounts shown on the Branch dashboard: ${accts.join(", ")} (shared accounts like Main account / QA Bank are ${accts.includes("QA Bank") ? "shown" : "not shown"})`);
}
{
  // Main, whole of December so far: revenue, orders, expenses, owed figures.
  const from = "2026-12-01";
  const to = "2026-12-31";
  const d = await owner.get(`/dashboard?storeId=${main}&from=${from}&to=${to}&timeZone=Asia/Kolkata`);
  const s = one(`SELECT count(*) c, coalesce(sum(total_amount),0)::text tot,
      coalesce((SELECT sum(x.refund_amount) FROM sale_returns x JOIN sales y ON y.id = x.sale_id WHERE y.store_id = ${q(main)} AND y.status='completed' AND x.status='completed' AND (y.sold_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN '${from}' AND '${to}'),0)::text ref
    FROM sales WHERE store_id = ${q(main)} AND status = 'completed' AND (sold_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN '${from}' AND '${to}'`);
  const exp = one(`SELECT coalesce(sum(total),0)::text t2 FROM expenses WHERE store_id = ${q(main)} AND expense_date BETWEEN '${from}' AND '${to}'`);
  r.eq("M6-D5", "Main, December: orders, revenue, expenses (pending bills included)", [Number(s.c), fmt(P(s.tot) - P(s.ref)), fmt(P(exp.t2))], [d.totals.orders, d.totals.revenue.toFixed(2), d.totals.expenses.toFixed(2)]);
  const collect = one(`SELECT coalesce(sum(b),0)::text v FROM (SELECT sum(amount) b FROM customer_credit_ledger WHERE tenant_id = ${q(seed.tenantId)} GROUP BY customer_id) z WHERE b > 0`).v;
  r.eq("M6-D6", "'customers owe' = sum of positive customer balances", fmt(P(collect)), d.toCollect.toFixed(2));
  const vendors = one(`SELECT coalesce(sum(greatest(p.total_amount - coalesce((SELECT sum(amount) FROM purchase_payments pp WHERE pp.purchase_id = p.id),0),0)),0)::text v FROM purchases p WHERE p.store_id = ${q(main)} AND p.status IN ('ordered','received')`).v;
  r.eq("M6-D7", "'owed to vendors' = unpaid on open Main purchases", fmt(P(vendors)), d.owedToVendors.toFixed(2));
  r.info("M6-D8", `Main dashboard accounts: ${d.accounts.map((a) => `${a.name} ${a.balance}`).join(", ")}; 'customers owe' counts customers of every store: ${d.toCollect}`);
  // Low stock list = active products at 10 or fewer.
  const low = d.lowStock.map((x) => x.sku).sort();
  r.info("M6-D9", `low stock (<= ${d.lowStockAt}) on Main: ${low.join(", ")}`);
}

// ---------- G: GST report for Main, December ----------
{
  const g = await owner.get(`/gst-report?storeId=${main}&month=2026-12&timeZone=Asia/Kolkata`);
  const inMonth = `s.store_id = ${q(main)} AND s.status = 'completed' AND (s.sold_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN '2026-12-01' AND '2026-12-31'`;
  // Sold taxable per rate, at the rate recorded on each sale line.
  const sold = rows(`SELECT round(i.gst_rate, 2)::float rate, sum(i.line_total - i.tax_amount)::text taxable, sum(i.tax_amount)::text tax
    FROM sale_items i JOIN sales s ON s.id = i.sale_id WHERE ${inMonth} AND s.source <> 'pos' AND s.gstin IS NOT NULL GROUP BY 1 ORDER BY 1`);
  const mism = sold.filter((d) => { const row = g.rates.find((x) => Number(x.rate) === d.rate); return !row || P(row.soldTaxable) !== P(d.taxable); });
  ok("M6-G1", `sold taxable per rate matches the sale lines (${sold.map((d) => `${d.rate}%: ${d.taxable}`).join(", ")})`, mism.length === 0, JSON.stringify(mism.map((d) => [d.rate, d.taxable, g.rates.find((x) => Number(x.rate) === d.rate)?.soldTaxable])));
  ok("M6-G2", "every rate: CGST = SGST, GST = CGST + SGST, net taxable = sold - returned", g.rates.every((x) => x.cgst === x.sgst && P(x.cgst) + P(x.sgst) === P(x.tax) && P(x.soldTaxable) - P(x.returnedTaxable) === P(x.taxable)), JSON.stringify(g.rates));
  ok("M6-G3", "rate rows add up to the report totals", g.rates.reduce((a, x) => a + P(x.tax), 0) === P(g.tax) && g.rates.reduce((a, x) => a + P(x.taxable), 0) === P(g.taxable), `${g.tax} / ${g.taxable}`);
  ok("M6-G4", "HSN rows add up to the same totals", g.hsn.reduce((a, x) => a + P(x.tax), 0) === P(g.tax) && g.hsn.reduce((a, x) => a + P(x.taxable), 0) === P(g.taxable), JSON.stringify(g.hsn).slice(0, 200));
  const soldTax = P(one(`SELECT coalesce(sum(i.tax_amount),0)::text v FROM sale_items i JOIN sales s ON s.id = i.sale_id WHERE ${inMonth} AND s.gstin IS NOT NULL`).v);
  const goodsTax = P(one(`SELECT coalesce(sum(round(i.tax_amount * ri.quantity / i.quantity, 2)),0)::text v FROM sale_return_items ri JOIN sale_items i ON i.id = ri.sale_item_id JOIN sale_returns x ON x.id = ri.sale_return_id JOIN sales s ON s.id = x.sale_id WHERE s.store_id = ${q(main)} AND x.status='completed'`).v);
  const returnedTax = soldTax - P(g.tax);
  ok("M6-G5", `GST given back on returns (${fmt(returnedTax)}) is between 0 and the GST inside the returned goods (${fmt(goodsTax)})`, returnedTax >= 0 && returnedTax <= goodsTax + 50, fmt(returnedTax));
  const billSum = g.bills.reduce((a, b) => a + P(b.cgst) + P(b.sgst), 0);
  ok("M6-G6", "bill rows (sales minus returns) add up to the report's GST", Math.abs(billSum - P(g.tax)) <= g.bills.length, `${fmt(billSum)} vs ${g.tax}`);
  const adminSales = Number(one(`SELECT count(*) c FROM sales s WHERE ${inMonth} AND s.source <> 'pos' AND s.gstin IS NOT NULL`).c);
  const offSales = one(`SELECT count(*) c, coalesce(sum(total_amount),0)::text v FROM sales s WHERE ${inMonth} AND s.source <> 'pos' AND s.gstin IS NULL`);
  r.info("M6-G7b", `${offSales.c} admin sale(s) worth ${offSales.v} made while GST was switched off are left out of the report entirely (not listed like till sales are)`);
  r.eq("M6-G7", "one bill row per completed GST sale of the month (cancelled and GST-off sales left out)", adminSales, g.bills.filter((b) => b.kind === "sale").length);
  const till = P(one(`SELECT coalesce(sum(total_amount),0)::text v FROM sales s WHERE ${inMonth} AND s.source = 'pos'`).v);
  r.eq("M6-G8", "'Till sales (no GST recorded)' = completed till sales of the month", fmt(till), g.tillSales);
  r.eq("M6-G9", "report carries the store's GSTIN and business name", ["33AABCQ1234F1Z0", "QA Traders Private Limited"], [g.gstin, g.businessName]);
  const br = await owner.raw("GET", `/gst-report?storeId=${branch}&month=2026-12&timeZone=Asia/Kolkata`);
  r.info("M6-G10", `GST report for Branch (GST off): ${br.status} ${br.status < 300 ? `tax ${br.body.tax}, till sales ${br.body.tillSales}` : br.body.error}`);
  const nov = await owner.get(`/gst-report?storeId=${main}&month=2026-11&timeZone=Asia/Kolkata`);
  r.eq("M6-G11", "November report is empty", "0.00", nov.tax);
}

printTieouts(databaseTieouts(seed.tenantId));
writeFileSync(new URL("../results/m6.json", import.meta.url), JSON.stringify(r.items, null, 2));
console.log(`\nM6 done: ${r.items.length} checks, ${r.items.filter((i) => i.verdict === "BUG").length} bugs`);
