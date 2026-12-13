// M1: pricing and GST. Many bills, mixed items, rates, included/on-top, line and bill discounts,
// decimals, both stores. Each bill: server preview vs independent calculation, line by line; then
// saved with a mix of payment combinations and checked again (sale record, stock, accounts).
import { writeFileSync } from "node:fs";
import { newId } from "../lib/api.mjs";
import { seed, signedIn, Results } from "../lib/context.mjs";
import { priceBill, P, rng } from "../lib/oracle.mjs";
import { ITEMS, STORE_GST, MAIN_SKUS, BRANCH_SKUS } from "../lib/catalog.mjs";
import { rows, q } from "../lib/db.mjs";
import { databaseTieouts, printTieouts } from "../lib/tieouts.mjs";

const r = new Results("M1 pricing");
const owner = await signedIn("owner");
const rand = rng(20261213);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const fmt = (p) => (p / 100).toFixed(2);

const stockOf = (sku) =>
  Number(rows(`SELECT coalesce(sum(available_quantity),0) AS s FROM inventory_batches WHERE variant_id = ${q(seed.variants[sku])}`)[0].s);
const balances = () =>
  Object.fromEntries(rows(`SELECT code, coalesce(store_id::text,'g') s, balance FROM payment_accounts WHERE tenant_id = ${q(seed.tenantId)}`).map((a) => [a.code + "@" + (a.s === "g" ? "global" : a.s === seed.stores.main ? "main" : "branch"), P(a.balance)]));

function toOracleLines(store, lines) {
  return lines.map((l) => {
    const it = ITEMS[l.sku];
    return { price: it.price, quantity: l.quantity, rate: STORE_GST[store] ? it.rate : null, included: it.included, discount: l.discount };
  });
}
function apiBody(store, lines, billDiscount) {
  return {
    storeId: seed.stores[store],
    lines: lines.map((l) => ({ variantId: seed.variants[l.sku], quantity: l.quantity, ...(l.discount ? { discount: l.discount } : {}) })),
    ...(billDiscount ? { billDiscount } : {}),
  };
}

/** Compares a preview with the independent calculation; returns the problems. */
function comparePreview(label, preview, expected) {
  const problems = [];
  const fields = ["subtotal", "lineDiscounts", "billDiscount", "tax", "total"];
  for (const f of fields) if (P(preview[f]) !== expected[f]) problems.push(`${f}: server ${preview[f]}, expected ${fmt(expected[f])}`);
  expected.lines.forEach((e, i) => {
    const s = preview.lines[i];
    for (const [sf, ef] of [["gross", "gross"], ["lineDiscount", "lineDiscount"], ["billShare", "billShare"], ["net", "net"], ["tax", "tax"], ["payable", "payable"]]) {
      if (P(s[sf]) !== e[ef]) problems.push(`line ${i + 1} ${s.sku} ${sf}: server ${s[sf]}, expected ${fmt(e[ef])}`);
    }
  });
  if (problems.length) r.bug(label, "preview differs from the rules", "see lines", problems.join("; "));
  return problems.length === 0;
}

// ---------- A. Random bills in both stores ----------
const discountChoice = () => {
  const x = rand();
  if (x < 0.55) return undefined;
  if (x < 0.75) return { type: "amount", value: pick([1, 2.5, 5, 7.75, 10, 20]) };
  return { type: "percent", value: pick([5, 7.5, 10, 12.5, 15, 33.33]) };
};
const payPlans = ["cash", "upi", "cash+upi", "card+cash", "credit-part", "credit-full"];
let saved = 0;
let previewOk = 0;
let combos = 0;
const local = {}; // stock we expect, per sku
for (const sku of Object.keys(ITEMS)) local[sku] = stockOf(sku);
const before = balances();
const expectedDelta = {};
const addDelta = (acct, p) => (expectedDelta[acct] = (expectedDelta[acct] ?? 0) + p);
const creditExpected = {};

for (let n = 0; n < 80; n++) {
  const store = n < 60 ? "main" : "branch";
  const skus = store === "main" ? MAIN_SKUS : BRANCH_SKUS;
  const count = 1 + Math.floor(rand() * Math.min(5, skus.length));
  const chosen = [...skus].sort(() => rand() - 0.5).slice(0, count);
  const lines = chosen.map((sku) => ({
    sku,
    quantity: ITEMS[sku].whole ? 1 + Math.floor(rand() * 3) : pick([0.25, 0.5, 0.75, 1.25, 1.5]),
    discount: discountChoice(),
  }));
  const billDiscount = rand() < 0.4 ? discountChoice() : undefined;
  const expected = priceBill(toOracleLines(store, lines), billDiscount);
  const body = apiBody(store, lines, billDiscount);
  combos++;
  const label = `M1-A${String(n + 1).padStart(2, "0")} ${store} ${lines.map((l) => `${l.quantity}x${l.sku}${l.discount ? `(-${l.discount.value}${l.discount.type === "percent" ? "%" : "rs"})` : ""}`).join(" ")}${billDiscount ? ` bill -${billDiscount.value}${billDiscount.type === "percent" ? "%" : "rs"}` : ""}`;

  const prev = await owner.raw("POST", "/till/preview", body);
  const short = lines.find((l) => local[l.sku] < l.quantity);
  if (prev.status !== 200) {
    if (short) {
      r.pass(label, `preview refused as out of stock: ${prev.body?.error}`);
      continue;
    }
    r.bug(label, "preview refused", "200", `${prev.status} ${JSON.stringify(prev.body)}`);
    continue;
  }
  if (comparePreview(label, prev.body, expected)) previewOk++;

  // Save it with a payment combination.
  const total = expected.total;
  const plan = pick(payPlans);
  const cashM = store === "main" ? "CASH@main" : "CASH@branch";
  const cashA = store === "main" ? "cash-drawer@main" : "cash-drawer@branch";
  const payments = [];
  let customerId;
  let onAccount = 0;
  if (total > 0) {
    const split = Math.max(1, Math.min(total - 1, Math.round(total * (0.2 + rand() * 0.6))));
    if (plan === "cash" || total < 2) payments.push([cashM, cashA, total]);
    else if (plan === "upi") payments.push(["UPI@global", "main@global", total]);
    else if (plan === "cash+upi") payments.push([cashM, cashA, split], ["UPI@global", "main@global", total - split]);
    else if (plan === "card+cash") payments.push(["CARD@global", "main@global", split], [cashM, cashA, total - split]);
    else if (plan === "credit-part") {
      customerId = pick(Object.values(seed.customers));
      onAccount = split;
      payments.push([cashM, cashA, total - split]);
    } else {
      customerId = pick(Object.values(seed.customers));
      onAccount = total;
    }
  }
  const id = newId();
  const res = await owner.raw("POST", "/sales", {
    ...body,
    id,
    expectedTotal: fmt(total),
    ...(customerId ? { customerId } : {}),
    ...(onAccount ? { onAccountAmount: fmt(onAccount) } : {}),
    payments: payments.map(([m, , amt]) => ({ paymentMethodId: seed.methods[m], amount: fmt(amt) })),
  });
  if (short) {
    if (res.status >= 400) r.pass(label, `sale refused, not enough stock: ${res.body?.error}`);
    else r.bug(label, "sale for more than the stock was saved", "refused", `${res.status}`);
    continue;
  }
  if (res.status !== 201) {
    r.bug(label + ` [${plan}]`, "sale not saved", "201", `${res.status} ${JSON.stringify(res.body)}`);
    continue;
  }
  saved++;
  for (const l of lines) local[l.sku] = Math.round((local[l.sku] - l.quantity) * 1000) / 1000;
  for (const [, acct, amt] of payments) addDelta(acct, amt);
  if (customerId) creditExpected[customerId] = (creditExpected[customerId] ?? 0) + onAccount;

  // The saved sale must carry exactly the previewed figures, line by line.
  const s = res.body;
  const dbLines = rows(`SELECT i.line_total, i.tax_amount, i.discount_amount, i.bill_discount_share, i.gst_rate, i.gst_included FROM sale_items i WHERE i.sale_id = ${q(id)} ORDER BY i.id`);
  const problems = [];
  if (P(s.total) !== total) problems.push(`total ${s.total} vs ${fmt(total)}`);
  if (P(s.tax) !== expected.tax) problems.push(`tax ${s.tax} vs ${fmt(expected.tax)}`);
  dbLines.forEach((d, i) => {
    const e = expected.lines[i];
    if (P(d.line_total) !== e.payable) problems.push(`line ${i + 1} line_total ${d.line_total} vs ${fmt(e.payable)}`);
    if (P(d.tax_amount) !== e.tax) problems.push(`line ${i + 1} tax ${d.tax_amount} vs ${fmt(e.tax)}`);
    if (P(d.bill_discount_share) !== e.billShare) problems.push(`line ${i + 1} bill share ${d.bill_discount_share} vs ${fmt(e.billShare)}`);
    // discount_amount holds the line's own discount plus its share of the bill discount.
    if (P(d.discount_amount) !== e.lineDiscount + e.billShare) problems.push(`line ${i + 1} total discount ${d.discount_amount} vs ${fmt(e.lineDiscount + e.billShare)}`);
  });
  const gstRow = rows(`SELECT gstin FROM sales WHERE id = ${q(id)}`)[0];
  if (STORE_GST[store] && gstRow.gstin !== seed.mainGstin) problems.push(`GSTIN on sale ${gstRow.gstin}`);
  if (!STORE_GST[store] && gstRow.gstin) problems.push(`GST-off store sale carries GSTIN ${gstRow.gstin}`);
  if (problems.length) r.bug(label + ` [${plan}]`, "saved sale differs from preview/rules", "same as preview", problems.join("; "));
}
r.info("M1-A", `${combos} random bills: ${previewOk} previews matched the rules line by line; ${saved} saved with mixed payments`);

// Stock after all sales = what we expect.
for (const sku of Object.keys(ITEMS)) {
  const now = stockOf(sku);
  if (Math.round(now * 1000) !== Math.round(local[sku] * 1000)) r.bug(`M1-STOCK ${sku}`, "stock after sales", local[sku], now);
}
r.pass("M1-STOCK", "stock checked for every item after the random sales");

// Money landed in the right accounts.
const after = balances();
for (const acct of Object.keys(after)) {
  const got = after[acct] - (before[acct] ?? 0);
  const want = expectedDelta[acct] ?? 0;
  if (got !== want) r.bug(`M1-MONEY ${acct}`, "account change after the sales", fmt(want), fmt(got));
  else r.pass(`M1-MONEY ${acct}`, `account moved by ${fmt(got)} as expected`);
}
for (const [cid, owed] of Object.entries(creditExpected)) {
  const led = P(rows(`SELECT coalesce(sum(amount),0) s FROM customer_credit_ledger WHERE customer_id = ${q(cid)}`)[0].s);
  r.eq(`M1-CREDIT ${cid.slice(-6)}`, "customer owes the pay-later part", fmt(owed), fmt(led));
}

// ---------- B. Hand-picked cases ----------
const main = seed.stores.main;
const sale = (extra) => owner.raw("POST", "/sales", { storeId: main, id: newId(), ...extra });
const cash = (amt) => [{ paymentMethodId: seed.methods["CASH@main"], amount: amt }];

// B1 documented example: one Rice 1 kg at 5% on top = 63.00, 3.00 tax; Notebook 12% included = 40.00 with 4.28 tax.
{
  const p = await owner.raw("POST", "/till/preview", { storeId: main, lines: [{ variantId: seed.variants.RICE1, quantity: 1 }, { variantId: seed.variants.NB100, quantity: 1 }] });
  r.eq("M1-B1a", "Rice 60 + 5% on top pays 63.00", ["63.00", "3.00"], [p.body.lines[0].payable, p.body.lines[0].tax]);
  r.eq("M1-B1b", "Notebook 40 with 12% included pays 40.00, tax inside 4.28", ["40.00", "4.28"], [p.body.lines[1].payable, p.body.lines[1].tax]);
}
// B2 100% bill discount: total 0, no payments.
{
  const res = await sale({ lines: [{ variantId: seed.variants.PENB, quantity: 1 }], billDiscount: { type: "percent", value: 100 }, expectedTotal: "0", payments: [] });
  r.eq("M1-B2", "100% bill discount saves a ₹0 sale with no payments", [201, "0.00"], [res.status, res.body?.total]);
}
// B3 line amount discount larger than the line: capped at the line.
{
  const p = await owner.raw("POST", "/till/preview", { storeId: main, lines: [{ variantId: seed.variants.PENB, quantity: 1, discount: { type: "amount", value: 50 } }, { variantId: seed.variants.MILK, quantity: 1 }] });
  r.eq("M1-B3", "₹50 off a ₹10 pen takes only ₹10; milk still 30", ["10.00", "0.00", "30.00"], [p.body?.lines?.[0]?.lineDiscount, p.body?.lines?.[0]?.payable, p.body?.total]);
}
// B4 percent over 100.
{
  const p = await owner.raw("POST", "/till/preview", { storeId: main, lines: [{ variantId: seed.variants.MILK, quantity: 1, discount: { type: "percent", value: 150 } }] });
  if (p.status >= 400) r.pass("M1-B4", `150% off refused: ${p.body?.error}`);
  else r.eq("M1-B4", "150% off is capped at 100% (line becomes 0)", "0.00", p.body?.total);
}
// B5 negative discount.
{
  const p = await owner.raw("POST", "/till/preview", { storeId: main, lines: [{ variantId: seed.variants.MILK, quantity: 1, discount: { type: "amount", value: -20 } }] });
  if (p.status === 200 && p.body.total === "30.00") r.pass("M1-B5", "negative discount ignored (total stays 30.00)");
  else if (p.status >= 400) r.pass("M1-B5", `negative discount refused: ${p.body?.error}`);
  else r.bug("M1-B5", "negative discount raises the price", "30.00 or refused", `${p.status} ${p.body?.total}`);
}
// B6 fractional quantity of a whole-number item.
{
  const res = await owner.raw("POST", "/till/preview", { storeId: main, lines: [{ variantId: seed.variants.PENB, quantity: 1.5 }] });
  if (res.status >= 400) r.pass("M1-B6", `1.5 pens refused: ${res.body?.error}`);
  else r.bug("M1-B6", "1.5 of a whole-number item accepted", "refused", JSON.stringify(res.body).slice(0, 120));
}
// B7 zero and negative quantity.
for (const [id, qy] of [["M1-B7a", 0], ["M1-B7b", -1]]) {
  const res = await sale({ lines: [{ variantId: seed.variants.PENB, quantity: qy }], expectedTotal: "0", payments: [] });
  if (res.status >= 400) r.pass(id, `quantity ${qy} refused: ${res.body?.error}`);
  else r.bug(id, `quantity ${qy} sale saved`, "refused", `${res.status} total ${res.body?.total}`);
}
// B8 total the cashier saw is out of date: nothing saved.
{
  const id = newId();
  const res = await owner.raw("POST", "/sales", { storeId: main, id, lines: [{ variantId: seed.variants.MILK, quantity: 1 }], expectedTotal: "25.00", payments: cash("25.00") });
  const n = rows(`SELECT count(*) c FROM sales WHERE id = ${q(id)}`)[0].c;
  r.eq("M1-B8", "wrong expected total refused and nothing saved", [409, 0], [res.status, Number(n)]);
}
// B9 payments don't add up.
{
  const id = newId();
  const res = await owner.raw("POST", "/sales", { storeId: main, id, lines: [{ variantId: seed.variants.MILK, quantity: 1 }], expectedTotal: "30.00", payments: cash("20.00") });
  r.eq("M1-B9", "payments short of the total refused", true, res.status >= 400);
  const over = await owner.raw("POST", "/sales", { storeId: main, id: newId(), lines: [{ variantId: seed.variants.MILK, quantity: 1 }], expectedTotal: "30.00", payments: cash("50.00") });
  r.eq("M1-B9b", "payments over the total refused (change is not a payment)", true, over.status >= 400);
}
// B10 same sale sent twice (double click / retry), and two at the same moment.
{
  const id = newId();
  const body = { storeId: main, id, lines: [{ variantId: seed.variants.PENK, quantity: 2 }], expectedTotal: "23.60", payments: cash("23.60") };
  const stock0 = stockOf("PENK");
  const [a, b] = await Promise.all([owner.raw("POST", "/sales", body), owner.raw("POST", "/sales", body)]);
  const c = await owner.raw("POST", "/sales", body);
  const n = Number(rows(`SELECT count(*) c FROM sales WHERE id = ${q(id)}`)[0].c);
  r.eq("M1-B10", "same sale sent 3 times (2 at once) saves once, stock down by 2 once", [true, 1, 2], [[a.status, b.status, c.status].every((s) => s < 300), n, stock0 - stockOf("PENK")]);
}
// B11 decimals: 1.255 kg sugar (more than 3 places), and 0.001 kg.
{
  const p = await owner.raw("POST", "/till/preview", { storeId: main, lines: [{ variantId: seed.variants.SUGAR, quantity: 0.001 }] });
  const e = priceBill([{ price: 45, quantity: 0.001, rate: 5, included: false }]);
  r.eq("M1-B11a", "0.001 kg sugar priced per rules", fmt(e.total), p.body?.total);
  const p2 = await owner.raw("POST", "/till/preview", { storeId: main, lines: [{ variantId: seed.variants.SUGAR, quantity: 1.2555 }] });
  r.info("M1-B11b", `1.2555 kg (4 decimals): ${p2.status} ${p2.body?.error ?? p2.body?.total}`);
}
// B12 an item from the other store on this store's bill.
{
  const res = await owner.raw("POST", "/till/preview", { storeId: main, lines: [{ variantId: seed.variants.BRPEN, quantity: 1 }] });
  r.eq("M1-B12", "Branch item refused on a Main bill", true, res.status >= 400);
}
// B13 same item on two lines of one bill.
{
  const e = priceBill([{ price: 10, quantity: 2, rate: 18, included: false }, { price: 10, quantity: 1, rate: 18, included: false, discount: { type: "amount", value: 1 } }]);
  const p = await owner.raw("POST", "/till/preview", { storeId: main, lines: [{ variantId: seed.variants.PENB, quantity: 2 }, { variantId: seed.variants.PENB, quantity: 1, discount: { type: "amount", value: 1 } }] });
  if (p.status === 200) r.eq("M1-B13", "same item on two lines priced per line", fmt(e.total), p.body.total);
  else r.info("M1-B13", `same item twice on one bill: ${p.status} ${p.body?.error}`);
}

printTieouts(databaseTieouts(seed.tenantId));
writeFileSync(new URL("../results/m1-pricing.json", import.meta.url), JSON.stringify(r.items, null, 2));
const bugs = r.items.filter((i) => i.verdict === "BUG").length;
console.log(`\nM1 done: ${r.items.length} checks, ${bugs} bugs`);
