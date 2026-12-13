// M3: suppliers, purchases (draft -> ordered -> part/full receipts, one-shot received), supplier
// payments, cancels, and hand stock movements. Checked against stock, batch costs, supplier owed,
// accounts, and selling from the new batches (oldest first, cost carried to the sale).
import { writeFileSync } from "node:fs";
import { newId } from "../lib/api.mjs";
import { seed, signedIn, Results } from "../lib/context.mjs";
import { rows, one, q } from "../lib/db.mjs";
import { databaseTieouts, printTieouts } from "../lib/tieouts.mjs";

const r = new Results("M3 purchases and stock");
const owner = await signedIn("owner");
const main = seed.stores.main;
const branch = seed.stores.branch;
const V = seed.variants;
const P = (x) => Math.round(Number(x) * 100);
const fmt = (p) => (p / 100).toFixed(2);
const stock = (sku, store = null) =>
  Number(one(`SELECT coalesce(sum(available_quantity),0) s FROM inventory_batches WHERE variant_id = ${q(V[sku])}${store ? ` AND store_id = ${q(store)}` : ""}`).s);
const bal = (id) => P(one(`SELECT balance FROM payment_accounts WHERE id = ${q(id)}`).balance);
const owed = (supplierId) =>
  P(one(`SELECT coalesce((SELECT sum(total_amount) FROM purchases WHERE supplier_id = ${q(supplierId)} AND status IN ('ordered','received')),0)
         - coalesce((SELECT sum(pp.amount) FROM purchase_payments pp JOIN purchases p ON p.id = pp.purchase_id WHERE p.supplier_id = ${q(supplierId)}),0) AS o`).o);
const refused = (id, what, res) =>
  res.status >= 400 ? r.pass(id, `${what}: refused (${res.body?.error})`) : r.bug(id, what, "refused", `${res.status} ${JSON.stringify(res.body).slice(0, 160)}`);
const ok = (id, what, res) => (res.status < 300 ? (r.pass(id, what), true) : (r.bug(id, what, "accepted", `${res.status} ${JSON.stringify(res.body).slice(0, 200)}`), false));

// ---------- P1: draft -> ordered -> two part deliveries -> three part payments ----------
const draft = await owner.raw("POST", "/purchases", {
  storeId: main,
  supplierId: seed.suppliers.grains,
  referenceNumber: "INV-1001",
  purchaseDate: "2026-12-05",
  adjustmentAmount: -10,
  taxAmount: 54,
  items: [
    { variantId: V.RICE1, quantity: 10, unitCost: 44 },
    { variantId: V.SUGAR, quantity: 12.5, unitCost: 36.4, discountAmount: 5 },
    { variantId: V.SOAP, quantity: 30, unitCost: 25 },
  ],
});
ok("M3-P1a", "draft purchase with 3 lines, bill tax 54, adjustment -10", draft);
const p1 = draft.body;
// Expected: gross 440 + 455 + 750 = 1645; discount 5; tax 54 spread by value; total 1645 - 5 + 54 - 10 = 1684.
r.eq("M3-P1b", "purchase totals (subtotal, discount, tax, total)", ["1645.00", "5.00", "54.00", "1684.00"], [p1.subtotalAmount, p1.discountAmount, p1.taxAmount, p1.totalAmount].map((x) => Number(x).toFixed(2)));
r.eq("M3-P1c", "line totals add up to total minus adjustment", fmt(P(p1.totalAmount) + 1000), fmt(p1.items.reduce((a, i) => a + P(i.lineTotal), 0)));
const s0 = { RICE1: stock("RICE1"), SUGAR: stock("SUGAR"), SOAP: stock("SOAP") };
refused("M3-P1d", "receiving stock on a draft", await owner.raw("POST", `/purchases/${p1.id}/receive`, { deliveryDate: "2026-12-06", lines: [{ purchaseItemId: p1.items[0].id, quantity: 1 }] }));
refused("M3-P1e", "paying a draft", await owner.raw("POST", `/purchases/${p1.id}/payments`, { paymentMethodId: seed.methods["BANK_TRANSFER@global"], paymentAccountId: seed.bankAccountId, amount: 100, date: "2026-12-06" }));
// Edit the draft (allowed) then place the order.
ok("M3-P1f", "draft edited (soap cost 25 -> 24)", await owner.raw("PUT", `/purchases/${p1.id}`, {
  supplierId: seed.suppliers.grains, referenceNumber: "INV-1001", purchaseDate: "2026-12-05", adjustmentAmount: -10, taxAmount: 54,
  items: [
    { variantId: V.RICE1, quantity: 10, unitCost: 44 },
    { variantId: V.SUGAR, quantity: 12.5, unitCost: 36.4, discountAmount: 5 },
    { variantId: V.SOAP, quantity: 30, unitCost: 24 },
  ],
}));
ok("M3-P1g", "order placed", await owner.raw("PUT", `/purchases/${p1.id}/status`, { status: "ordered" }));
const p1b = rows(`SELECT id, variant_id, quantity, unit_cost FROM purchase_items WHERE purchase_id = ${q(p1.id)} ORDER BY id`);
const item = (sku) => p1b.find((i) => i.variant_id === V[sku]).id;
refused("M3-P1h", "editing a placed order", await owner.raw("PUT", `/purchases/${p1.id}`, { supplierId: seed.suppliers.grains, purchaseDate: "2026-12-05", items: [{ variantId: V.RICE1, quantity: 1, unitCost: 1 }] }));
// First delivery: part of each.
ok("M3-P1i", "first delivery: 4 rice, 5 kg sugar, 30 soap", await owner.raw("POST", `/purchases/${p1.id}/receive`, { deliveryDate: "2026-12-07", lines: [{ purchaseItemId: item("RICE1"), quantity: 4 }, { purchaseItemId: item("SUGAR"), quantity: 5 }, { purchaseItemId: item("SOAP"), quantity: 30 }] }));
refused("M3-P1j", "receiving 7 more rice when only 6 are still to come", await owner.raw("POST", `/purchases/${p1.id}/receive`, { deliveryDate: "2026-12-08", lines: [{ purchaseItemId: item("RICE1"), quantity: 7 }] }));
refused("M3-P1k", "cancelling an order that has received stock", await owner.raw("PUT", `/purchases/${p1.id}/status`, { status: "cancelled" }));
{
  const pr = (await owner.get(`/purchases?storeId=${main}`)).find?.((x) => x.id === p1.id) ?? (await owner.get(`/purchases?storeId=${main}`)).purchases?.find((x) => x.id === p1.id);
  r.eq("M3-P1l", "after a part delivery the order shows received but not fully", ["received", false], [pr?.status, pr?.fullyReceived]);
}
ok("M3-P1m", "second delivery: rest of rice and sugar", await owner.raw("POST", `/purchases/${p1.id}/receive`, { deliveryDate: "2026-12-08", lines: [{ purchaseItemId: item("RICE1"), quantity: 6 }, { purchaseItemId: item("SUGAR"), quantity: 7.5 }] }));
r.eq("M3-P1n", "stock up by exactly what was received", [s0.RICE1 + 10, s0.SUGAR + 12.5, s0.SOAP + 30], [stock("RICE1"), stock("SUGAR"), stock("SOAP")]);
{
  const b = rows(`SELECT v.sku, b.received_quantity::text q, b.unit_cost::text c, b.received_at::date::text d FROM inventory_batches b JOIN variants v ON v.id = b.variant_id WHERE b.purchase_item_id IN (SELECT id FROM purchase_items WHERE purchase_id = ${q(p1.id)}) ORDER BY b.received_at, v.sku`);
  r.eq("M3-P1o", "one batch per delivery per line, dated on its delivery", 5, b.length);
  r.info("M3-P1p", `batch costs recorded: ${b.map((x) => `${x.sku} ${Number(x.q)}@${Number(x.c)}`).join(", ")} (line discount 5 and bill adjustment -10 and tax are not in the stock cost)`);
}
// Payments: 3 parts, two accounts; overpay; more than the account holds.
const ow0 = owed(seed.suppliers.grains);
r.eq("M3-P1q", "supplier owed = purchase total (1684 less the 30 from the soap cost edit)", "1654.00", fmt(ow0));
const bank0 = bal(seed.bankAccountId);
const cash0 = bal(seed.accounts["cash-drawer@main"]);
ok("M3-P1r", "pay 500 by bank transfer from QA Bank", await owner.raw("POST", `/purchases/${p1.id}/payments`, { paymentMethodId: seed.methods["BANK_TRANSFER@global"], paymentAccountId: seed.bankAccountId, amount: 500, date: "2026-12-09" }));
ok("M3-P1s", "pay 184.50 cash from the Main drawer", await owner.raw("POST", `/purchases/${p1.id}/payments`, { paymentMethodId: seed.methods["CASH@main"], paymentAccountId: seed.accounts["cash-drawer@main"], amount: 184.5, date: "2026-12-09" }));
refused("M3-P1t", "pay more cash than the Main drawer holds", await owner.raw("POST", `/purchases/${p1.id}/payments`, { paymentMethodId: seed.methods["CASH@main"], paymentAccountId: seed.accounts["cash-drawer@main"], amount: 999999, date: "2026-12-09" }));
{
  const over = await owner.raw("POST", `/purchases/${p1.id}/payments`, { paymentMethodId: seed.methods["BANK_TRANSFER@global"], paymentAccountId: seed.bankAccountId, amount: 1500, date: "2026-12-10" });
  if (over.status < 300) r.bug("M3-P1u", "paying 1500 when 999.50 is left is accepted (supplier overpaid)", "refused or a warning", `accepted; owed now ${fmt(owed(seed.suppliers.grains))}`);
  else r.pass("M3-P1u", `overpaying a supplier refused (${over.body?.error})`);
}
const paidNow = P(one(`SELECT coalesce(sum(amount),0) s FROM purchase_payments WHERE purchase_id = ${q(p1.id)}`).s);
r.eq("M3-P1v", "QA Bank and cash drawer dropped by what was paid from each", [fmt(bank0 - (paidNow - 18450)), fmt(cash0 - 18450)], [fmt(bal(seed.bankAccountId)), fmt(bal(seed.accounts["cash-drawer@main"]))]);
{
  const listed = await owner.get(`/purchases/${p1.id}/payments`);
  const arr = Array.isArray(listed) ? listed : listed.payments ?? [];
  r.eq("M3-P1w", "payments listed on the purchase add up to what was paid", fmt(paidNow), fmt(arr.reduce((a, x) => a + P(x.amount), 0)));
}
{
  const led = rows(`SELECT count(*) c FROM account_ledger WHERE kind = 'purchase_payment' AND source_id IN (SELECT id FROM purchase_payments WHERE purchase_id = ${q(p1.id)})`)[0].c;
  r.eq("M3-P1x", "one ledger row per purchase payment", rows(`SELECT count(*) c FROM purchase_payments WHERE purchase_id = ${q(p1.id)}`)[0].c, led);
}
refused("M3-P1y", "a payment of 0", await owner.raw("POST", `/purchases/${p1.id}/payments`, { paymentMethodId: seed.methods["BANK_TRANSFER@global"], paymentAccountId: seed.bankAccountId, amount: 0, date: "2026-12-10" }));

// ---------- P2: one-shot "already received" purchase, Branch store ----------
const brPen0 = stock("BRPEN", branch);
const mainPen0 = stock("PENB");
const one2 = await owner.raw("POST", "/purchases/received", { storeId: branch, supplierId: seed.suppliers.paper, referenceNumber: "PH-77", purchaseDate: "2026-12-10", items: [{ variantId: V.BRPEN, quantity: 50, unitCost: 5.5 }, { variantId: V.BRNB, quantity: 10, unitCost: 22 }] });
ok("M3-P2a", "already-received purchase in Branch", one2);
r.eq("M3-P2b", "Branch pen stock up 50, Main pens untouched", [brPen0 + 50, mainPen0], [stock("BRPEN", branch), stock("PENB")]);
r.eq("M3-P2c", "status received and fully received", ["received", true], [one2.body?.status, one2.body?.fullyReceived]);
refused("M3-P2d", "Main item on a Branch purchase", await owner.raw("POST", "/purchases/received", { storeId: branch, supplierId: seed.suppliers.paper, purchaseDate: "2026-12-10", items: [{ variantId: V.PENB, quantity: 1, unitCost: 1 }] }));
refused("M3-P2e", "same supplier reference number twice", await owner.raw("POST", "/purchases/received", { storeId: branch, supplierId: seed.suppliers.paper, referenceNumber: "PH-77", purchaseDate: "2026-12-11", items: [{ variantId: V.BRPEN, quantity: 1, unitCost: 1 }] }));
// Pay a Branch purchase from Main's cash drawer.
{
  const x = await owner.raw("POST", `/purchases/${one2.body.id}/payments`, { paymentMethodId: seed.methods["CASH@main"], paymentAccountId: seed.accounts["cash-drawer@main"], amount: 10, date: "2026-12-10" });
  if (x.status < 300) r.bug("M3-P2f", "Branch purchase paid from Main's cash drawer", "refused (Main's drawer belongs to Main)", "accepted");
  else r.pass("M3-P2f", `paying a Branch purchase from Main's drawer refused (${x.body?.error})`);
}

// ---------- P3: order then cancel; cancel after a payment ----------
const p3 = (await owner.raw("POST", "/purchases", { storeId: main, supplierId: seed.suppliers.fmcg, purchaseDate: "2026-12-11", items: [{ variantId: V.BIS, quantity: 24, unitCost: 17 }] })).body;
await owner.raw("PUT", `/purchases/${p3.id}/status`, { status: "ordered" });
const bankBefore3 = bal(seed.bankAccountId);
await owner.raw("POST", `/purchases/${p3.id}/payments`, { paymentMethodId: seed.methods["BANK_TRANSFER@global"], paymentAccountId: seed.bankAccountId, amount: 200, date: "2026-12-11" });
const cancel = await owner.raw("PUT", `/purchases/${p3.id}/status`, { status: "cancelled" });
if (cancel.status < 300) {
  const after = bal(seed.bankAccountId);
  r.info("M3-P3a", `an order with a ₹200 advance can be cancelled; QA Bank stays ${fmt(after)} (was ${fmt(bankBefore3)} before the advance) - the advance is not returned or shown as owed back`);
  const ow = owed(seed.suppliers.fmcg);
  r.info("M3-P3b", `FMCG supplier balance after cancelling: ${fmt(ow)} (negative = supplier owes us)`);
} else r.pass("M3-P3a", `cancelling an order with a payment refused (${cancel.body?.error})`);
refused("M3-P3c", "receiving on a cancelled order", await owner.raw("POST", `/purchases/${p3.id}/receive`, { deliveryDate: "2026-12-12", lines: [{ purchaseItemId: p3.items[0].id, quantity: 1 }] }));

// ---------- S: hand stock movements ----------
const vb = (sku) => owner.get(`/variants/${V[sku]}/batches`);
const milkBatches = await vb("MILK");
const milkBatch = (Array.isArray(milkBatches) ? milkBatches : milkBatches.batches)[0];
const m0 = stock("MILK");
ok("M3-S1", "remove 3 milk (damaged) from its batch", await owner.raw("POST", `/variants/${V.MILK}/movements`, { batchId: milkBatch.id, action: "remove", quantity: 3, note: "damaged" }));
refused("M3-S2", "remove more milk than the batch has", await owner.raw("POST", `/variants/${V.MILK}/movements`, { batchId: milkBatch.id, action: "remove", quantity: 10000 }));
ok("M3-S3", "add 5 milk as a new batch at cost 27", await owner.raw("POST", `/variants/${V.MILK}/movements`, { batchId: null, action: "add", quantity: 5, unitCost: 27, note: "found" }));
refused("M3-S4", "add a new batch with no cost", await owner.raw("POST", `/variants/${V.MILK}/movements`, { batchId: null, action: "add", quantity: 5 }));
refused("M3-S5", "remove with no batch", await owner.raw("POST", `/variants/${V.MILK}/movements`, { batchId: null, action: "remove", quantity: 1 }));
r.eq("M3-S6", "milk stock = before - 3 + 5", m0 + 2, stock("MILK"));
ok("M3-S7", "count: the first milk batch actually has 10", await owner.raw("POST", `/variants/${V.MILK}/movements`, { batchId: milkBatch.id, action: "count", quantity: 10 }));
r.eq("M3-S8", "after the count the batch holds 10", 10, Number(one(`SELECT available_quantity FROM inventory_batches WHERE id = ${q(milkBatch.id)}`).available_quantity));
refused("M3-S9", "1.5 milk (whole-number item)", await owner.raw("POST", `/variants/${V.MILK}/movements`, { batchId: milkBatch.id, action: "remove", quantity: 1.5 }));
ok("M3-S10", "count to 0", await owner.raw("POST", `/variants/${V.MILK}/movements`, { batchId: milkBatch.id, action: "count", quantity: 0 }));
{
  const mv = await owner.get(`/variants/${V.MILK}/movements`);
  const list = Array.isArray(mv) ? mv : mv.movements ?? mv.rows ?? [];
  r.info("M3-S11", `milk movement history shows ${list.length} rows; kinds: ${[...new Set(list.map((m) => m.type ?? m.movementType ?? m.kind))].join(", ")}`);
}

// ---------- FIFO: selling takes the oldest batch first, and the sale's cost is that batch's ----------
// Rice: seed batch (50 @45, 1 Dec), then 4 @44 (7 Dec), 6 @44 (8 Dec). Empty the oldest, cross into the next.
{
  const oldest = rows(`SELECT id, available_quantity::float q, unit_cost::float c FROM inventory_batches WHERE variant_id = ${q(V.RICE1)} ORDER BY received_at, id`);
  const take = oldest[0].q + 2; // all of the oldest + 2 from the next
  const total = (take * 63).toFixed(2);
  const sale = await owner.raw("POST", "/sales", { storeId: main, id: newId(), lines: [{ variantId: V.RICE1, quantity: take }], expectedTotal: total, payments: [{ paymentMethodId: seed.methods["CASH@main"], amount: total }] });
  ok("M3-F1", `sold ${take} rice: all ${oldest[0].q} of the oldest batch + 2 of the next`, sale);
  const used = rows(`SELECT sib.quantity::float q, b.unit_cost::float c, b.received_at FROM sale_item_batches sib JOIN inventory_batches b ON b.id = sib.batch_id JOIN sale_items i ON i.id = sib.sale_item_id WHERE i.sale_id = ${q(sale.body?.id)} ORDER BY b.received_at`);
  r.eq("M3-F2", "taken from the two oldest batches in order", [[oldest[0].q, oldest[0].c], [2, oldest[1].c]], used.map((u) => [u.q, u.c]));
}

printTieouts(databaseTieouts(seed.tenantId));
writeFileSync(new URL("../results/m3.json", import.meta.url), JSON.stringify(r.items, null, 2));
console.log(`\nM3 done: ${r.items.length} checks, ${r.items.filter((i) => i.verdict === "BUG").length} bugs`);
