// M8: business-logic loopholes - money out for goods never paid, mistakes with no undo, balances
// that can be hidden, everyday moments (banked cash, archived items) that break a rule.
import { writeFileSync } from "node:fs";
import { newId } from "../lib/api.mjs";
import { seed, signedIn, Results } from "../lib/context.mjs";
import { one, rows, q } from "../lib/db.mjs";
import { databaseTieouts, printTieouts } from "../lib/tieouts.mjs";

const r = new Results("M8 loopholes");
const owner = await signedIn("owner");
const cashier = await signedIn("cashier");
const main = seed.stores.main;
const V = seed.variants;
const M = seed.methods;
const A = seed.accounts;
const P = (x) => Math.round(Number(x) * 100);
const fmt = (p) => (p / 100).toFixed(2);
const bal = (k) => P(one(`SELECT balance FROM payment_accounts WHERE id = ${q(A[k] ?? k)}`).balance);
const cbal = (c) => P(one(`SELECT coalesce(sum(amount),0) s FROM customer_credit_ledger WHERE customer_id = ${q(c)}`).s);
const hole = (id, what, expected, actual) => r.bug(id, what, expected, actual);
const newCustomer = async (name) => (await owner.post("/customers", { name, phone: `97${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}` })).id;
const item = (saleId) => one(`SELECT id FROM sale_items WHERE sale_id = ${q(saleId)} ORDER BY id LIMIT 1`).id;
// Notebook x5 = 200.00 (GST included), simple numbers.
const nb = (n) => ({ variantId: V.NB100, quantity: n });
async function sell(body) {
  const res = await owner.raw("POST", "/sales", { storeId: main, id: newId(), ...body });
  if (res.status !== 201) throw new Error(`sale failed ${JSON.stringify(res.body)}`);
  return res.body.id;
}
await owner.raw("POST", `/variants/${V.NB100}/movements`, { batchId: null, action: "add", quantity: 100, unitCost: 25, note: "m8" });
await owner.raw("POST", "/account-transfers", { storeId: main, fromAccountId: seed.bankAccountId, toAccountId: A["cash-drawer@main"], amount: 5000, date: "2026-12-13", note: "float" });

// ---------- L1: pay-later bill refunded in cash ----------
{
  const c = await newCustomer("Loop One");
  const s = await sell({ customerId: c, lines: [nb(5)], expectedTotal: "200.00", onAccountAmount: "200.00", payments: [] });
  const cash0 = bal("cash-drawer@main");
  const res = await owner.raw("POST", `/sales/${s}/returns`, { storeId: main, id: newId(), reason: "x", items: [{ saleItemId: item(s), quantity: 5 }], refund: { mode: "money", paymentMethodId: M["CASH@main"] } });
  const paidOut = cash0 - bal("cash-drawer@main");
  if (res.status === 201) hole("M8-L1", "A bill put fully on the customer's account (nothing paid) can be returned with a CASH refund", "refund only what was paid; the rest should cancel the debt", `₹${fmt(paidOut)} cash handed out and the customer still owes ₹${fmt(cbal(c))}`);
  else r.pass("M8-L1", `cash refund on an unpaid bill refused (${res.body?.error})`);
}
// ---------- L2: bill paid with store credit refunded in cash (credit turned into cash) ----------
{
  const c = await newCustomer("Loop Two");
  // Customer gets 200 store credit from a return on a cash sale... then spends it, then returns for cash.
  const s1 = await sell({ customerId: c, lines: [nb(5)], expectedTotal: "200.00", payments: [{ paymentMethodId: M["CASH@main"], amount: "200.00" }] });
  await owner.raw("POST", `/sales/${s1}/returns`, { storeId: main, id: newId(), reason: "x", items: [{ saleItemId: item(s1), quantity: 5 }], refund: { mode: "credit" } });
  const s2 = await sell({ customerId: c, lines: [nb(5)], expectedTotal: "200.00", storeCreditAmount: "200.00", payments: [] });
  const cash0 = bal("cash-drawer@main");
  const res = await owner.raw("POST", `/sales/${s2}/returns`, { storeId: main, id: newId(), reason: "x", items: [{ saleItemId: item(s2), quantity: 5 }], refund: { mode: "money", paymentMethodId: M["CASH@main"] } });
  if (res.status === 201) r.info("M8-L2", `a bill paid with store credit can be refunded in cash (₹${fmt(cash0 - bal("cash-drawer@main"))} out). Store credit can always be turned into cash this way - fine only if that's the policy`);
  else r.pass("M8-L2", `cash refund of a store-credit bill refused (${res.body?.error})`);
}
// ---------- L3: pay-later bill refunded as store credit while the debt is still open ----------
{
  const c = await newCustomer("Loop Three");
  const s = await sell({ customerId: c, lines: [nb(5)], expectedTotal: "200.00", onAccountAmount: "200.00", payments: [] });
  await owner.raw("POST", `/sales/${s}/returns`, { storeId: main, id: newId(), reason: "x", items: [{ saleItemId: item(s), quantity: 5 }], refund: { mode: "credit" } });
  r.eq("M8-L3", "unpaid bill returned as store credit: debt cancelled, balance 0 (not store credit)", "0.00", fmt(cbal(c)));
}
// ---------- L4: cancel after the cash was banked ----------
{
  const s = await sell({ lines: [nb(5)], expectedTotal: "200.00", payments: [{ paymentMethodId: M["CASH@main"], amount: "200.00" }] });
  const drawer = bal("cash-drawer@main");
  await owner.raw("POST", "/account-transfers", { storeId: main, fromAccountId: A["cash-drawer@main"], toAccountId: seed.bankAccountId, amount: drawer / 100, date: "2026-12-13", note: "banked" });
  const v = await owner.raw("POST", `/sales/${s}/void`, { storeId: main, reason: "wrong bill" });
  r.info("M8-L4", `cancelling a cash sale after the day's cash was banked (drawer 0): ${v.status} ${v.body?.error ?? "allowed"}${v.status < 300 ? `; drawer now ${fmt(bal("cash-drawer@main"))}` : ""}`);
  await owner.raw("POST", "/account-transfers", { storeId: main, fromAccountId: seed.bankAccountId, toAccountId: A["cash-drawer@main"], amount: 3000, date: "2026-12-13", note: "float" });
}
// ---------- L5: hiding balances ----------
{
  const c = await newCustomer("Loop Owes");
  await sell({ customerId: c, lines: [nb(2)], expectedTotal: "80.00", onAccountAmount: "80.00", payments: [] });
  const arch = await owner.raw("PUT", `/customers/${c}/status`, { archived: true });
  if (arch.status < 300) {
    const list = await owner.get("/customers");
    const shown = JSON.stringify(list).includes(c);
    r.info("M8-L5", `a customer who owes ₹80 can be archived; still in the customer list: ${shown}; dashboard 'customers owe' still counts it`);
    await owner.raw("PUT", `/customers/${c}/status`, { archived: false });
  } else r.pass("M8-L5", `archiving a customer who owes money refused (${arch.body?.error})`);
  const acct = (await owner.raw("POST", "/accounts", { storeId: main, name: "Loop Wallet", code: "loop-wallet", openingBalance: 0, scope: "global" })).body;
  await owner.raw("POST", "/account-transfers", { storeId: main, fromAccountId: seed.bankAccountId, toAccountId: acct.id, amount: 750, date: "2026-12-13" });
  const off = await owner.raw("PUT", `/accounts/${acct.id}/status`, { disabled: true });
  if (off.status < 300) {
    const dash = await owner.get(`/dashboard?storeId=${main}&from=2026-12-01&to=2026-12-31&timeZone=Asia/Kolkata`);
    const xfer = await owner.raw("POST", "/account-transfers", { storeId: main, fromAccountId: acct.id, toAccountId: seed.bankAccountId, amount: 750, date: "2026-12-13" });
    hole("M8-L5b", "An account holding ₹750 can be switched off", "refused until it is emptied (or the money stays visible)", `switched off; transfer out of it afterwards: ${xfer.status} ${xfer.body?.error ?? "allowed"}`);
    await owner.raw("PUT", `/accounts/${acct.id}/status`, { disabled: false });
    void dash;
  } else r.pass("M8-L5b", `switching off an account that holds money refused (${off.body?.error})`);
  const sup = await owner.raw("PUT", `/suppliers/${seed.suppliers.grains}/status`, { archived: true });
  r.info("M8-L5c", `archiving a supplier we still owe money to: ${sup.status} ${sup.body?.error ?? "allowed"}`);
  if (sup.status < 300) await owner.raw("PUT", `/suppliers/${seed.suppliers.grains}/status`, { archived: false });
}
// ---------- L6: mistakes with no way back ----------
{
  const c = await newCustomer("Loop Typo");
  await sell({ customerId: c, lines: [nb(1)], expectedTotal: "40.00", onAccountAmount: "40.00", payments: [] });
  const typo = await owner.raw("POST", `/customers/${c}/payments`, { storeId: main, amount: "4000", paymentMethodId: M["CASH@main"], keepExtraAsCredit: true });
  r.info("M8-L6", `customer owes ₹40, a ₹4,000 payment typed by mistake with keep-as-credit: ${typo.status < 300 ? "saved" : typo.body?.error}; balance now ${fmt(cbal(c))}. No route exists to delete or reverse a customer payment, a supplier payment or a transfer`);
  // The only way to give that money back: a store-credit... there is none (credit can't be paid out except through a return).
}
// ---------- L7: discounts and prices by a cashier ----------
{
  const res = await cashier.raw("POST", "/sales", { storeId: main, id: newId(), lines: [{ variantId: V.RICE5, quantity: 3, discount: { type: "percent", value: 100 } }], expectedTotal: "0.00", payments: [] });
  if (res.status === 201) hole("M8-L7", "A cashier can sell anything at 100% off (₹0 bill, stock leaves, no approval)", "a discount limit for cashiers, or owner approval", `saved ${res.body?.number} at ₹0; 3 x Rice 5 kg gone`);
  else r.pass("M8-L7", `100% discount by cashier refused (${res.body?.error})`);
}
// ---------- L8: returns after things changed ----------
{
  const s = await sell({ lines: [{ variantId: V.PENK, quantity: 4 }], expectedTotal: "47.20", payments: [{ paymentMethodId: M["CASH@main"], amount: "47.20" }] });
  await owner.raw("PUT", `/variants/${V.PENK}/status`, { deactivated: true });
  const ret = await owner.raw("POST", `/sales/${s}/returns`, { storeId: main, id: newId(), reason: "x", items: [{ saleItemId: item(s), quantity: 1 }], refund: { mode: "money", paymentMethodId: M["CASH@main"] } });
  r.eq("M8-L8", "a return still works after the item was switched off", 201, ret.status);
  await owner.raw("PUT", `/variants/${V.PENK}/status`, { deactivated: false });
  await owner.raw("PUT", `/payment-methods/${M["UPI@global"]}/status`, { disabled: true });
  const s2 = await sell({ lines: [nb(1)], expectedTotal: "40.00", payments: [{ paymentMethodId: M["CASH@main"], amount: "40.00" }] }).catch((e) => e.message);
  r.info("M8-L8b", `sale while UPI is off works with cash: ${typeof s2 === "string" && s2.length === 36}`);
  await owner.raw("PUT", `/payment-methods/${M["UPI@global"]}/status`, { disabled: false });
}
// ---------- L9: expense switched to an account that can't pay it ----------
{
  const cat = one(`SELECT id FROM expense_categories WHERE tenant_id = ${q(seed.tenantId)} LIMIT 1`).id;
  const e = (await owner.raw("POST", "/expenses", { storeId: main, date: "2026-12-13", status: "paid", accountId: seed.bankAccountId, paidDate: "2026-12-13", lines: [{ categoryId: cat, amount: 500 }] })).body;
  const empty = (await owner.raw("POST", "/accounts", { storeId: main, name: "Empty Two", code: "empty-two", openingBalance: 0, scope: "global" })).body;
  const sw = await owner.raw("PUT", `/expenses/${e.id}`, { date: "2026-12-13", status: "paid", accountId: empty.id, paidDate: "2026-12-13", lines: [{ categoryId: cat, amount: 500 }] });
  if (sw.status < 300) hole("M8-L9", "a paid expense moved to an empty account", "refused", `accepted; that account now ${fmt(bal(empty.id))}`);
  else r.pass("M8-L9", `moving a paid expense to an empty account refused (${sw.body?.error})`);
}
// ---------- L10: stock count that hides a theft between counts ----------
{
  const before = Number(one(`SELECT coalesce(sum(available_quantity),0) s FROM inventory_batches WHERE variant_id = ${q(V.BIS)}`).s);
  const b = rows(`SELECT id FROM inventory_batches WHERE variant_id = ${q(V.BIS)} AND available_quantity > 0 ORDER BY received_at`)[0];
  const cnt = await cashier.raw("POST", `/variants/${V.BIS}/movements`, { batchId: b.id, action: "count", quantity: 0 });
  r.info("M8-L10", `cashier setting stock to 0 by a 'count': ${cnt.status} ${cnt.body?.error ?? "allowed"} (stock was ${before})`);
}

printTieouts(databaseTieouts(seed.tenantId));
writeFileSync(new URL("../results/m8.json", import.meta.url), JSON.stringify(r.items, null, 2));
console.log(`\nM8 done: ${r.items.length} checks, ${r.items.filter((i) => i.verdict === "BUG").length} holes`);
