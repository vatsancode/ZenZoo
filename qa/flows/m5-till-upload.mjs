// M5: the till app's offline sales arriving at the server (POST /pos/sales/batch) and the admin's
// "Needs attention" follow-up: flags, stock owed (shortfalls), held sales (retry with stand-ins,
// settle), duplicates, and what each does to stock, accounts and customers.
import { writeFileSync } from "node:fs";
import { API_URL, newId } from "../lib/api.mjs";
import { seed, signedIn, Results } from "../lib/context.mjs";
import { rows, one, q } from "../lib/db.mjs";
import { priceBill, rng } from "../lib/oracle.mjs";
import { databaseTieouts, printTieouts } from "../lib/tieouts.mjs";
import { ITEMS } from "../lib/catalog.mjs";

const r = new Results("M5 till upload");
const owner = await signedIn("owner");
const main = seed.stores.main;
const branch = seed.stores.branch;
const V = seed.variants;
const M = seed.methods;
const A = seed.accounts;
const rand = rng(2026);
const P = (x) => Math.round(Number(x) * 100);
const fmt = (p) => (p / 100).toFixed(2);
const stock = (sku, store = main) => Number(one(`SELECT coalesce(sum(available_quantity),0) s FROM inventory_batches WHERE variant_id = ${q(V[sku])} AND store_id = ${q(store)}`).s);
const owedOf = (sku) => Number(one(`SELECT coalesce(sum(quantity - filled_quantity),0) s FROM sale_item_shortfalls WHERE variant_id = ${q(V[sku])} AND closed_at IS NULL`).s);
const bal = (k) => P(one(`SELECT balance FROM payment_accounts WHERE id = ${q(A[k] ?? k)}`).balance);
const cbal = (cid) => P(one(`SELECT coalesce(sum(amount),0) s FROM customer_credit_ledger WHERE customer_id = ${q(cid)}`).s);
const ok = (id, what, cond, actual) => (cond ? r.pass(id, what) : r.bug(id, what, "as described", actual));

// ---------- Pair two tills (Main, Branch) ----------
async function pairTill(storeId, name) {
  const dev = await owner.post("/pos-devices", { storeId, name });
  const key = `qa-key-${newId().replace(/-/g, "")}`;
  const res = await fetch(`${API_URL}/pos/pair`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: dev.pairingCode, deviceKey: key }) });
  const body = await res.json();
  if (res.status !== 200) throw new Error(`pair failed ${res.status} ${JSON.stringify(body)}`);
  const prefix = one(`SELECT receipt_prefix FROM pos_devices WHERE id = ${q(dev.id)}`).receipt_prefix;
  return { id: dev.id, storeId, token: body.accessToken, prefix, n: 0, code: dev.pairingCode, key };
}
const till = await pairTill(main, "QA Till Main");
const brTill = await pairTill(branch, "QA Till Branch");
r.pass("M5-D1", `paired Main till (prefix ${till.prefix}) and Branch till (prefix ${brTill.prefix})`);
{
  const again = await fetch(`${API_URL}/pos/pair`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: till.code, deviceKey: `qa-key-${newId().replace(/-/g, "")}` }) });
  ok("M5-D2", "the same pairing code used by a second device is refused", again.status === 400, again.status);
}

const members = Object.fromEntries(rows(`SELECT m.id, r.name FROM tenant_memberships m JOIN roles r ON r.id = m.role_id WHERE m.tenant_id = ${q(seed.tenantId)}`).map((m) => [m.name, m.id]));
const cashier = { membershipId: members.Cashier ?? members.Owner, name: "QA Cashier" };
const itemIdOf = Object.fromEntries(rows(`SELECT id, sellable_id FROM variants WHERE tenant_id = ${q(seed.tenantId)}`).map((v) => [v.id, v.sellable_id]));

/** A till sale exactly as the till app builds it: no tax, prices from the till's own copy. */
function tillSale(t, lines, opts = {}) {
  const priced = priceBill(lines.map((l) => ({ quantity: l.quantity, price: l.price })), opts.billDiscount);
  const total = priced.total ?? priced.lines.reduce((a, l) => a + l.net, 0);
  let payments = opts.payments ?? [{ methodId: M[`CASH@${t.storeId === main ? "main" : "branch"}`], code: "CASH", name: "Cash", share: 1 }];
  // Split the total across the payment shares; the last one takes what is left.
  let left = total;
  payments = payments.map((p, i) => {
    const amount = i === payments.length - 1 ? left : Math.floor(total * p.share);
    left -= amount;
    const out = { methodId: p.methodId, code: p.code, name: p.name, amount };
    if (p.code === "CASH") out.tendered = Math.ceil(amount / 10000) * 10000 || amount;
    return out;
  }).filter((p) => p.amount > 0);
  t.n += 1;
  return {
    version: 1,
    id: opts.id ?? newId(),
    storeId: opts.storeId ?? t.storeId,
    deviceId: t.id,
    receiptNumber: opts.receiptNumber ?? `${t.prefix}-${String(t.n).padStart(6, "0")}`,
    soldAt: opts.soldAt ?? new Date(Date.now() - 60_000).toISOString(),
    cashier: opts.cashier ?? cashier,
    customer: opts.customer ?? null,
    lines: lines.map((l, i) => ({
      itemId: itemIdOf[l.variantId] ?? newId(),
      variantId: l.variantId,
      name: l.name ?? "item",
      quantity: l.quantity,
      unitPrice: P(l.price),
      gross: priced.lines[i].gross,
      billShare: priced.lines[i].billShare,
      net: priced.lines[i].net,
      note: "",
    })),
    billDiscount: opts.billDiscount ? { type: opts.billDiscount.type, value: Number(opts.billDiscount.value), amount: priced.lines.reduce((a, l) => a + l.billShare, 0) } : null,
    subtotal: priced.lines.reduce((a, l) => a + l.gross, 0),
    total,
    payments,
    change: payments.reduce((a, p) => a + (p.tendered === undefined ? 0 : p.tendered - p.amount), 0),
  };
}
async function upload(t, sales, tries = 2) {
  let res;
  try {
    res = await fetch(`${API_URL}/pos/sales/batch`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${t.token}` }, body: JSON.stringify({ sales }) });
  } catch (e) {
    // A connection the server already closed (idle keep-alive) - the till app retries too.
    if (tries > 1) { r.info("M5-NET", `upload connection reset (${e.cause?.code}); sent again`); return upload(t, sales, tries - 1); }
    throw e;
  }
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body, results: body.results ?? [] };
}
const L = (sku, quantity, price = ITEMS[sku].price) => ({ variantId: V[sku], quantity, price, name: sku });
const CASH = { methodId: M["CASH@main"], code: "CASH", name: "Cash" };
const UPI = { methodId: M["UPI@global"], code: "UPI", name: "UPI" };
const CARD = { methodId: M["CARD@global"], code: "CARD", name: "Card" };

// ---------- U1: a day's batch of 15 ordinary sales, mixed baskets and payments ----------
const skus = ["RICE1", "NB100", "PENB", "PENK", "BIS", "SUGAR"];
const payPlans = [[{ ...CASH, share: 1 }], [{ ...UPI, share: 1 }], [{ ...CASH, share: 0.4 }, { ...UPI, share: 0.6 }], [{ ...CARD, share: 0.5 }, { ...CASH, share: 0.5 }]];
const before = Object.fromEntries(skus.map((s) => [s, stock(s)]));
const acct0 = { cash: bal("cash-drawer@main"), main: bal("main@global") };
const batch = [];
for (let i = 0; i < 15; i++) {
  const n = 1 + Math.floor(rand() * 4);
  const lines = [];
  for (let k = 0; k < n; k++) {
    const sku = skus[Math.floor(rand() * skus.length)];
    lines.push(L(sku, sku === "SUGAR" ? Math.round((0.25 + rand() * 2) * 1000) / 1000 : 1 + Math.floor(rand() * 3)));
  }
  const bd = i % 3 === 0 ? { type: "percent", value: 5 } : i % 3 === 1 ? { type: "amount", value: "3.50" } : undefined;
  const cust = i % 4 === 0 ? { id: seed.customers.priya, name: "Priya" } : null;
  batch.push(tillSale(till, lines, { billDiscount: bd, payments: payPlans[i % payPlans.length], customer: cust }));
}
const u1 = await upload(till, batch);
ok("M5-U1a", "15 ordinary till sales all saved with no flags", u1.status === 200 && u1.results.every((x) => x.result === "saved" && x.flags.length === 0), JSON.stringify(u1.results.filter((x) => x.result !== "saved" || x.flags.length)).slice(0, 300));
{
  const sold = {};
  for (const s of batch) for (const l of s.lines) sold[l.name] = Math.round(((sold[l.name] ?? 0) + l.quantity) * 1000) / 1000;
  const wrong = skus.filter((s) => Math.round((before[s] - (sold[s] ?? 0)) * 1000) / 1000 !== stock(s));
  ok("M5-U1b", "stock dropped by exactly what the tills sold, per item", wrong.length === 0, wrong.map((s) => `${s} ${before[s]}-${sold[s]} vs ${stock(s)}`).join("; "));
  const want = { cash: 0, main: 0 };
  for (const s of batch) for (const p of s.payments) want[p.code === "CASH" ? "cash" : "main"] += p.amount;
  r.eq("M5-U1c", "cash drawer and Main account up by the till payments", [fmt(want.cash), fmt(want.main)], [fmt(bal("cash-drawer@main") - acct0.cash), fmt(bal("main@global") - acct0.main)]);
  const saved = rows(`SELECT id, total_amount::text tot, tax_amount::text tx, sale_number, source FROM sales WHERE id IN (${batch.map((s) => q(s.id)).join(",")})`);
  ok("M5-U1d", "each saved total matches the till's total, receipt number kept", saved.every((s) => { const b = batch.find((x) => x.id === s.id); return P(s.tot) === b.total && s.sale_number === b.receiptNumber && s.source === "pos"; }), JSON.stringify(saved.slice(0, 2)));
  const taxed = saved.filter((s) => P(s.tx) > 0).length;
  r.info("M5-U1e", `GST store, till sales: ${taxed} of ${saved.length} carry any GST. Rice 1 kg costs ₹60.00 on the till but ₹63.00 at the admin POS (5% on top); these sales add no tax to the GST report`);
}

// ---------- U2: the same batch again (lost reply) and twice at once ----------
{
  const cash = bal("cash-drawer@main");
  const again = await upload(till, batch);
  ok("M5-U2a", "uploading the same 15 again: all 'already saved', nothing changes", again.results.every((x) => x.result === "already_saved") && cash === bal("cash-drawer@main"), JSON.stringify(again.results.slice(0, 2)));
  const s = tillSale(till, [L("BIS", 2)]);
  const b0 = stock("BIS");
  const [x, y] = await Promise.all([upload(till, [s]), upload(till, [s])]);
  ok("M5-U2b", "one sale uploaded twice at the same moment is saved once", [x.results[0].result, y.results[0].result].sort().join() === "already_saved,saved" && stock("BIS") === b0 - 2, `${x.results[0].result}/${y.results[0].result}, stock ${stock("BIS")} vs ${b0 - 2}`);
  const changed = { ...s, total: s.total + 100 };
  const z = await upload(till, [changed]);
  ok("M5-U2c", "a different sale under an id already used is rejected", z.results[0].result === "rejected", JSON.stringify(z.results[0]));
}

// ---------- U3: things that changed while the till was offline -> saved and flagged ----------
{
  // Price changed: till still sells pens at 9.
  const s1 = tillSale(till, [L("PENB", 5, 9), L("NB100", 1)]);
  // Out of stock: sell 10 more milk than there is.
  const milkNow = stock("MILK");
  const s2 = tillSale(till, [L("MILK", milkNow + 10)]);
  // Clock wrong (2 h ahead) and an old sale (40 days ago).
  const s3 = tillSale(till, [L("PENK", 1)], { soldAt: new Date(Date.now() + 2 * 3600_000).toISOString() });
  const s4 = tillSale(till, [L("PENK", 1)], { soldAt: new Date(Date.now() - 40 * 86400_000).toISOString() });
  // Cashier unknown; customer archived; same receipt number as s1.
  await owner.raw("PUT", `/customers/${seed.customers.anita}/status`, { archived: true });
  const s5 = tillSale(till, [L("PENK", 1)], { cashier: { membershipId: newId(), name: "Ghost" }, customer: { id: seed.customers.anita, name: "Anita" } });
  const s6 = tillSale(till, [L("BIS", 1)], { receiptNumber: s1.receiptNumber });
  // Method switched off since: UPI disabled before upload.
  await owner.raw("PUT", `/payment-methods/${M["UPI@global"]}/status`, { disabled: true });
  const s7 = tillSale(till, [L("NB100", 2)], { payments: [{ ...UPI, share: 1 }] });
  // Item switched off in the catalogue since.
  const bisSellable = itemIdOf[V.BIS];
  await owner.raw("PUT", `/catalogue/items/${bisSellable}/enabled`, { enabled: false });
  const s8 = tillSale(till, [L("BIS", 1)]);
  const main0 = bal("main@global");
  const u3 = await upload(till, [s1, s2, s3, s4, s5, s6, s7, s8]);
  await owner.raw("PUT", `/payment-methods/${M["UPI@global"]}/status`, { disabled: false });
  await owner.raw("PUT", `/catalogue/items/${bisSellable}/enabled`, { enabled: true });
  await owner.raw("PUT", `/customers/${seed.customers.anita}/status`, { archived: false });
  const res = Object.fromEntries(u3.results.map((x, i) => [`s${i + 1}`, x]));
  const has = (k, f) => res[k]?.result === "saved" && res[k].flags.includes(f);
  ok("M5-U3a", "price changed: saved at the till's price, flagged price_changed", has("s1", "price_changed") && P(one(`SELECT total_amount FROM sales WHERE id = ${q(s1.id)}`).total_amount) === s1.total, JSON.stringify(res.s1));
  ok("M5-U3b", "sold more milk than in stock: saved, flagged stock_short, stock at 0 and 10 owed", has("s2", "stock_short") && stock("MILK") === 0 && owedOf("MILK") === 10, `${JSON.stringify(res.s2)} stock ${stock("MILK")} owed ${owedOf("MILK")}`);
  const s3row = one(`SELECT sold_at FROM sales WHERE id = ${q(s3.id)}`);
  ok("M5-U3c", "till clock 2 h ahead: saved at upload time, flagged clock_wrong", has("s3", "clock_wrong") && new Date(s3row.sold_at) <= new Date(), JSON.stringify(res.s3));
  ok("M5-U3d", "sale 40 days old: saved, flagged old_sale", has("s4", "old_sale"), JSON.stringify(res.s4));
  ok("M5-U3e", "unknown cashier + archived customer: saved, both flagged", has("s5", "cashier_missing") && has("s5", "customer_archived"), JSON.stringify(res.s5));
  ok("M5-U3f", "same printed receipt number: saved as ...-D1, flagged duplicate_number", has("s6", "duplicate_number") && res.s6.saleNumber === `${s1.receiptNumber}-D1`, JSON.stringify(res.s6));
  ok("M5-U3g", "UPI switched off since: saved, flagged method_off, money still in Main account", has("s7", "method_off") && bal("main@global") - main0 === s7.total, `${JSON.stringify(res.s7)} main +${fmt(bal("main@global") - main0)}`);
  ok("M5-U3h", "item switched off in the catalogue since: saved, flagged item_unavailable", has("s8", "item_unavailable"), JSON.stringify(res.s8));

  // Needs attention shows them; checking a flag needs a note for some kinds.
  const att = await owner.get(`/sales/attention?storeId=${main}`);
  const flaggedIds = new Set(att.flagged.map((f) => f.saleId));
  ok("M5-A1", "Needs attention lists every flagged sale", [s1, s3, s4, s5, s6, s7, s8].every((s) => flaggedIds.has(s.id)), [...flaggedIds].length);
  ok("M5-A2", "Needs attention shows the 10 milk owed", att.owed.some((o) => o.saleId === s2.id && Number(o.owed) === 10), JSON.stringify(att.owed).slice(0, 200));
  const cnt = await owner.get(`/sales/attention/count?storeId=${main}`);
  r.info("M5-A3", `attention count: ${JSON.stringify(cnt)}`);
  const pf = att.flagged.find((f) => f.saleId === s1.id).flags.find((f) => f.kind === "price_changed");
  const noNote = await owner.raw("POST", `/sales/flags/${pf.id}/check?storeId=${main}`, {});
  r.info("M5-A4", `checking off a price flag with no note: ${noNote.status} ${noNote.body?.error ?? ""}`);
  const withNote = await owner.raw("POST", `/sales/flags/${pf.id}/check?storeId=${main}`, { note: "till had old price, fine" });
  ok("M5-A5", "checking off a flag with a note works and it leaves the list", withNote.status < 300 && !(await owner.get(`/sales/attention?storeId=${main}`)).flagged.some((f) => f.flags.some((x) => x.id === pf.id)), withNote.status);

  // Owed stock: a return before the stock is recorded is refused; adding 6 fills 6 (oldest first), counting closes the rest.
  const item2 = one(`SELECT id FROM sale_items WHERE sale_id = ${q(s2.id)}`).id;
  const early = await owner.raw("POST", `/sales/${s2.id}/returns`, { storeId: main, id: newId(), reason: "x", items: [{ saleItemId: item2, quantity: milkNow + 10 }], refund: { mode: "none" } });
  ok("M5-S1", "returning the whole line (incl. the 10 owed) before that stock is recorded is refused", early.status >= 400, `${early.status} ${JSON.stringify(early.body).slice(0, 150)}`);
  await owner.raw("POST", `/variants/${V.MILK}/movements`, { batchId: null, action: "add", quantity: 6, unitCost: 26, note: "delivery" });
  ok("M5-S2", "adding 6 milk pays 6 of the 10 owed; shelf stays 0", owedOf("MILK") === 4 && stock("MILK") === 0, `owed ${owedOf("MILK")} stock ${stock("MILK")}`);
  const cost = one(`SELECT count(*) c FROM sale_item_batches WHERE sale_item_id = ${q(item2)}`).c;
  r.info("M5-S3", `the owed milk line now takes cost from ${cost} batches`);
  await owner.raw("POST", `/variants/${V.MILK}/movements`, { batchId: null, action: "add", quantity: 10, unitCost: 26, note: "delivery 2" });
  ok("M5-S4", "adding 10 more pays the last 4; shelf shows 6", owedOf("MILK") === 0 && stock("MILK") === 6, `owed ${owedOf("MILK")} stock ${stock("MILK")}`);
  const flagOpen = one(`SELECT count(*) c FROM sale_flags WHERE sale_id = ${q(s2.id)} AND kind = 'stock_short' AND resolved_at IS NULL`)?.c;
  r.info("M5-S5", `stock_short flag still open after the owed stock was paid: ${flagOpen}`);
  ok("M5-S6", "return of milk after it was paid off works and stock goes back", (await owner.raw("POST", `/sales/${s2.id}/returns`, { storeId: main, id: newId(), reason: "x", items: [{ saleItemId: item2, quantity: 2 }], refund: { mode: "money", paymentMethodId: M["CASH@main"] } })).status === 201 && stock("MILK") === 8, stock("MILK"));
}
{
  // A count closes owed units without taking stock twice; cancelling a sale closes them too.
  const sv = stock("PENK");
  const sa = tillSale(till, [L("PENK", sv + 5)]);
  const sb = tillSale(till, [L("PENK", 3)]);
  await upload(till, [sa, sb]);
  ok("M5-S7", "two till sales owing pens: 8 owed", owedOf("PENK") === 8, owedOf("PENK"));
  await owner.raw("POST", `/sales/${sb.id}/void`, { storeId: main, reason: "test" });
  ok("M5-S8", "cancelling one closes its 3 owed; 5 still owed", owedOf("PENK") === 5 && stock("PENK") === 0, `owed ${owedOf("PENK")} stock ${stock("PENK")}`);
  const batchId = rows(`SELECT id FROM inventory_batches WHERE variant_id = ${q(V.PENK)} ORDER BY received_at LIMIT 1`)[0].id;
  await owner.raw("POST", `/variants/${V.PENK}/movements`, { batchId, action: "count", quantity: 40 });
  ok("M5-S9", "a shelf count of 40 closes the 5 owed without taking them again; stock 40", owedOf("PENK") === 0 && stock("PENK") === 40, `owed ${owedOf("PENK")} stock ${stock("PENK")}`);
}

// ---------- U4: held sales (can't be stored as a sale) ----------
{
  // A Branch item and a Branch cash method on a Main till.
  const h1 = tillSale(till, [L("BRNB", 2), L("PENB", 1)]);
  const h2 = tillSale(till, [L("NB100", 1)], { payments: [{ methodId: M["CASH@branch"], code: "CASH", name: "Cash (Branch)", share: 1 }] });
  const h3 = tillSale(till, [L("BRPEN", 3)]);
  const pen0 = stock("PENB");
  const nb0 = stock("NB100");
  const u4 = await upload(till, [h1, h2, h3]);
  ok("M5-H1", "three sales with another store's item or method are held, not saved", u4.results.every((x) => x.result === "held") && one(`SELECT count(*) c FROM sales WHERE id IN (${[h1, h2, h3].map((s) => q(s.id)).join(",")})`).c === 0, JSON.stringify(u4.results));
  ok("M5-H2", "held sales touch no stock", stock("PENB") === pen0 && stock("NB100") === nb0, "");
  const again = await upload(till, [h1]);
  ok("M5-H3", "uploading a held sale again answers 'held' again (no duplicate)", again.results[0].result === "held" && Number(one(`SELECT count(*) c FROM held_sales WHERE id = ${q(h1.id)}`).c) === 1, JSON.stringify(again.results[0]));
  const att = await owner.get(`/sales/attention?storeId=${main}`);
  const held1 = att.held.find((h) => h.id === h1.id);
  ok("M5-H4", "Needs attention marks the Branch notebook as missing", held1?.lines.find((l) => l.variantId === V.BRNB)?.missing === true, JSON.stringify(held1).slice(0, 200));
  // Retry without choosing a stand-in: still held.
  const r0 = await owner.raw("POST", `/held-sales/${h1.id}/retry?storeId=${main}`, {});
  ok("M5-H5", "retry without a stand-in stays held", r0.body?.outcome === "held", JSON.stringify(r0.body));
  // Retry with the Main notebook standing in.
  const r1 = await owner.raw("POST", `/held-sales/${h1.id}/retry?storeId=${main}`, { items: [{ from: V.BRNB, to: V.NB100 }] });
  ok("M5-H6", "retry with Main notebook standing in: saved, Main stock -2 notebooks -1 pen", r1.body?.outcome === "saved" && stock("NB100") === nb0 - 2 && stock("PENB") === pen0 - 1, `${JSON.stringify(r1.body)} nb ${stock("NB100")} pen ${stock("PENB")}`);
  const r1b = await owner.raw("POST", `/held-sales/${h1.id}/retry?storeId=${main}`, { items: [{ from: V.BRNB, to: V.NB100 }] });
  ok("M5-H7", "retrying again after it was saved does nothing", r1b.body?.outcome === "already_resolved" && stock("NB100") === nb0 - 2, JSON.stringify(r1b.body));
  const late = await upload(till, [h1]);
  r.info("M5-H8", `the till uploading the held sale again after admin saved it answers: ${JSON.stringify(late.results[0])}`);
  // Method stand-in.
  const cash0 = bal("cash-drawer@main");
  const r2 = await owner.raw("POST", `/held-sales/${h2.id}/retry?storeId=${main}`, { methods: [{ from: M["CASH@branch"], to: M["CASH@main"] }] });
  ok("M5-H9", "retry with Main cash standing in for Branch cash: saved, money in Main drawer", r2.body?.outcome === "saved" && bal("cash-drawer@main") - cash0 === h2.total, `${JSON.stringify(r2.body)} +${fmt(bal("cash-drawer@main") - cash0)}`);
  // Settle the third with and without a note.
  const n0 = await owner.raw("POST", `/held-sales/${h3.id}/settle?storeId=${main}`, { note: "" });
  ok("M5-H10", "settling a held sale without a note is refused", n0.status >= 400, n0.status);
  const n1 = await owner.raw("POST", `/held-sales/${h3.id}/settle?storeId=${main}`, { note: "Branch pens sold by mistake, cash handed to Branch" });
  ok("M5-H11", "settling with a note clears it, no sale is made", n1.status < 300 && Number(one(`SELECT count(*) c FROM sales WHERE id = ${q(h3.id)}`).c) === 0 && !(await owner.get(`/sales/attention?storeId=${main}`)).held.some((h) => h.id === h3.id), JSON.stringify(n1.body));
  const n2 = await owner.raw("POST", `/held-sales/${h3.id}/retry?storeId=${main}`, { items: [{ from: V.BRPEN, to: V.PENB }] });
  ok("M5-H12", "a settled held sale can't then be saved as well", n2.body?.outcome === "already_resolved", JSON.stringify(n2.body));
}

// ---------- U5: sales that can't be trusted are rejected ----------
{
  const good = () => tillSale(till, [L("PENB", 2), L("NB100", 1)]);
  const cases = [
    ["total doesn't add up", (s) => ({ ...s, total: s.total + 1 })],
    ["payments short of the total", (s) => ({ ...s, payments: [{ ...s.payments[0], amount: s.payments[0].amount - 100, tendered: undefined }], change: 0 })],
    ["line net doesn't add up", (s) => ({ ...s, lines: [{ ...s.lines[0], net: s.lines[0].net + 50 }, s.lines[1]] })],
    ["sale for another store", (s) => ({ ...s, storeId: branch })],
    ["receipt prefix no till of this store has", (s) => ({ ...s, receiptNumber: "T99-000001" })],
    ["discount over 100%", (s) => ({ ...s, billDiscount: { type: "percent", value: 150, amount: 0 } })],
    ["zero quantity", (s) => ({ ...s, lines: [{ ...s.lines[0], quantity: 0 }] })],
    ["wrong change", (s) => ({ ...s, change: s.change + 100 })],
    ["unknown version", (s) => ({ ...s, version: 2 })],
  ];
  const cash0 = bal("cash-drawer@main");
  const sent = cases.map(([, f]) => f(good()));
  const u5 = await upload(till, sent);
  cases.forEach(([what], i) => {
    const res = u5.results[i];
    const want = what === "unknown version" ? "retry" : "rejected";
    ok(`M5-X${i + 1}`, `${what}: ${want}`, res?.result === want, JSON.stringify(res));
  });
  ok("M5-X10", "nothing from the rejected sales reached the drawer", bal("cash-drawer@main") === cash0, fmt(bal("cash-drawer@main") - cash0));
  const pl = tillSale(till, [L("PENB", 1)], { payments: [{ methodId: one(`SELECT id FROM payment_methods WHERE is_customer_credit AND tenant_id = ${q(seed.tenantId)} LIMIT 1`)?.id ?? newId(), code: "PAY_LATER", name: "Pay later", share: 1 }] });
  const pr = await upload(till, [pl]);
  r.info("M5-X11", `till sale paid by pay later: ${JSON.stringify(pr.results[0])}`);
  const big = await upload(till, Array.from({ length: 21 }, () => good()));
  ok("M5-X12", "21 sales in one upload refused (max 20)", big.status === 413, big.status);
  const noAuth = await fetch(`${API_URL}/pos/sales/batch`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sales: [] }) });
  ok("M5-X13", "upload with no till token refused", noAuth.status === 401, noAuth.status);
}

// ---------- U6: Branch till, and a till switched off ----------
{
  await owner.raw("POST", `/variants/${V.BRRICE1}/movements`, { batchId: null, action: "add", quantity: 20, unitCost: 45, note: "restock" });
  await owner.raw("POST", `/variants/${V.BRPEN}/movements`, { batchId: null, action: "add", quantity: 20, unitCost: 6, note: "restock" });
  const br0 = { rice: stock("BRRICE1", branch), cash: bal("cash-drawer@branch") };
  const bs = [1, 2, 3].map((k) => tillSale(brTill, [L("BRRICE1", k), L("BRPEN", 2)], { payments: [{ methodId: M["CASH@branch"], code: "CASH", name: "Cash", share: 1 }] }));
  const ub = await upload(brTill, bs);
  ok("M5-B1", "3 Branch till sales saved; Branch rice -6; Branch drawer up", ub.results.every((x) => x.result === "saved") && stock("BRRICE1", branch) === br0.rice - 6 && bal("cash-drawer@branch") - br0.cash === bs.reduce((a, s) => a + s.total, 0), JSON.stringify(ub.results).slice(0, 200));
  const cross = await upload(brTill, [tillSale(brTill, [L("PENB", 1)], { payments: [{ methodId: M["CASH@branch"], code: "CASH", name: "Cash", share: 1 }] })]);
  ok("M5-B2", "Branch till selling a Main item is held", cross.results[0]?.result === "held", JSON.stringify(cross.results[0]));
  const usedMain = await upload(brTill, [{ ...tillSale(till, [L("PENB", 1)]) }]);
  ok("M5-B3", "Branch till sending a sale stamped with the Main till's id is rejected", usedMain.results[0]?.result === "rejected", JSON.stringify(usedMain.results[0]));
  // Switch the Branch till off: its sales stop uploading.
  await owner.raw("POST", `/pos-devices/${brTill.id}/revoke`, {});
  const off = await upload(brTill, [tillSale(brTill, [L("BRPEN", 1)], { payments: [{ methodId: M["CASH@branch"], code: "CASH", name: "Cash", share: 1 }] })]);
  r.info("M5-B4", `a switched-off till uploading a sale it already made gets: ${off.status} ${JSON.stringify(off.body).slice(0, 120)} (that sale stays on the tablet until the till is paired again)`);
}

printTieouts(databaseTieouts(seed.tenantId));
writeFileSync(new URL("../results/m5.json", import.meta.url), JSON.stringify(r.items, null, 2));
console.log(`\nM5 done: ${r.items.length} checks, ${r.items.filter((i) => i.verdict === "BUG").length} bugs`);
