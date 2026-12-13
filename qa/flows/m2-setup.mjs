// M2: setup, catalogue, stores and "changing things after the fact" (F1, F9, F11 parts).
import { writeFileSync } from "node:fs";
import { newId } from "../lib/api.mjs";
import { seed, signedIn, Results } from "../lib/context.mjs";
import { gstin } from "../lib/gstin.mjs";
import { rows, one, q } from "../lib/db.mjs";
import { databaseTieouts, printTieouts } from "../lib/tieouts.mjs";

const r = new Results("M2 setup");
const owner = await signedIn("owner");
const main = seed.stores.main;
const branch = seed.stores.branch;
const V = seed.variants;
const cash = (store, amt) => [{ paymentMethodId: seed.methods[store === main ? "CASH@main" : "CASH@branch"], amount: amt }];
const preview = (storeId, lines) => owner.raw("POST", "/till/preview", { storeId, lines });
const sell = (storeId, lines, total, extra = {}) =>
  owner.raw("POST", "/sales", { storeId, id: newId(), lines, expectedTotal: total, payments: cash(storeId, total), ...extra });
const refused = (id, what, res) =>
  res.status >= 400 ? r.pass(id, `${what}: refused (${res.body?.error})`) : r.bug(id, what, "refused", `${res.status} ${JSON.stringify(res.body).slice(0, 160)}`);
const accepted = (id, what, res) =>
  res.status < 300 ? r.pass(id, what) : r.bug(id, what, "accepted", `${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);

// ---------- Store GST details ----------
const gstPut = (storeId, body) => owner.raw("PUT", `/stores/${storeId}/gst`, { enabled: true, businessName: "QA Traders Private Limited", address: "", addressSame: true, ...body });
refused("M2-G1", "GSTIN with a wrong check digit", await gstPut(branch, { gstin: "29AABCQ1234F1Z1" === gstin("29", "AABCQ1234F") ? "29AABCQ1234F1Z2" : "29AABCQ1234F1Z1" }));
refused("M2-G2", "GSTIN 14 characters", await gstPut(branch, { gstin: "29AABCQ1234F1Z" }));
{
  const res = await gstPut(branch, { gstin: gstin("29", "AABCQ1234F").toLowerCase() });
  if (res.status < 300) {
    const saved = one(`SELECT gstin FROM stores WHERE id = ${q(branch)}`)?.gstin;
    r.eq("M2-G3", "lowercase GSTIN accepted and stored in capitals", gstin("29", "AABCQ1234F"), saved);
  } else r.info("M2-G3", `lowercase GSTIN refused: ${res.body?.error}`);
}
{
  // Tamil Nadu GSTIN (33) on the Karnataka store (29).
  const res = await gstPut(branch, { gstin: gstin("33", "AABCQ1234F") });
  if (res.status < 300) r.info("M2-G4", "a GSTIN from another state (33) is accepted on a Karnataka (29) store; bills would show the wrong state");
  else r.pass("M2-G4", `GSTIN from another state refused: ${res.body?.error}`);
}
refused("M2-G5", "GST on with no business name", await gstPut(branch, { gstin: gstin("29", "AABCQ1234F"), businessName: "" }));
// A store with no address can't switch GST on with "same as store address".
const bare = await owner.raw("POST", "/stores", { name: "Kiosk", code: "kiosk", type: "retail", addressLine1: "", addressLine2: "", city: "", stateCode: "", pinCode: "", phone: "", email: "" });
if (bare.status < 300) {
  const kioskId = bare.body.id ?? bare.body.store?.id;
  refused("M2-G6", "GST on for a store with no address (bills must carry one)", await gstPut(kioskId, { gstin: gstin("33", "AABCK1111K") }));
} else r.info("M2-G6", `store with no address can't even be created: ${bare.body?.error}`);
// Leave Branch with GST off, as the seed intends.
await owner.raw("PUT", `/stores/${branch}/gst`, { enabled: false, gstin: "", businessName: "", address: "", addressSame: true });
r.eq("M2-G7", "Branch back to GST off", false, one(`SELECT gst_enabled FROM stores WHERE id = ${q(branch)}`)?.gst_enabled ?? false);

// ---------- Changing things after a sale: old sales keep what they were sold with ----------
const before = await sell(main, [{ variantId: V.RICE1, quantity: 1 }, { variantId: V.NB100, quantity: 1 }], "103.00");
accepted("M2-F9a", "reference sale before the changes (Rice 63.00 + Notebook 40.00)", before);
const refId = before.body?.id;
const snap = (id) => one(`SELECT s.total_amount, s.tax_amount, s.gstin, s.address, s.gst_business_name, (SELECT json_agg(json_build_object('u', i.unit_price, 'r', i.gst_rate, 't', i.tax_amount) ORDER BY i.id) FROM sale_items i WHERE i.sale_id = s.id) AS items FROM sales s WHERE s.id = ${q(id)}`);
const snap0 = snap(refId);

// 1. Price change: Rice 60 -> 70, rate 5 -> 12 (on top).
const prod = rows(`SELECT v.id, v.name, v.sku, v.base_price, v.gst_rate, v.gst_included FROM variants v WHERE v.id = ${q(V.RICE1)}`)[0];
accepted("M2-F9b", "price and GST rate of Rice 1 kg changed to 70 at 12%", await owner.raw("PUT", `/variants/${V.RICE1}`, { name: prod.name, sku: prod.sku, basePrice: 70, gstRate: 12, gstIncluded: false }));
{
  const p = await preview(main, [{ variantId: V.RICE1, quantity: 1 }]);
  r.eq("M2-F9c", "new bill uses new price and rate (70 + 12% = 78.40)", "78.40", p.body?.total);
}
// 2. Store address and GST name change.
await owner.raw("PUT", `/stores/${main}`, { name: "Main", addressLine1: "99 New Road", addressLine2: "", city: "Chennai", stateCode: "33", pinCode: "600001", phone: "9840000001", email: "main@qatraders.test" });
await owner.raw("PUT", `/stores/${main}/gst`, { enabled: true, gstin: seed.mainGstin, businessName: "QA Traders Renamed Pvt Ltd", address: "", addressSame: true });
// 3. Product renamed.
const sellable = one(`SELECT s.id, s.category_id FROM sellables s JOIN variants v ON v.sellable_id = s.id WHERE v.id = ${q(V.NB100)}`);
await owner.raw("PUT", `/products/${sellable.id}`, { name: "Notebook Long", categoryId: sellable.category_id, hsnCode: "4820" });
r.eq("M2-F9d", "old sale unchanged after price, rate, address, business name and product name changes", JSON.stringify(snap0), JSON.stringify(snap(refId)));
{
  const shown = await owner.get(`/sales/${refId}?storeId=${main}`);
  r.eq("M2-F9e", "old sale page still shows old address and business name", [snap0.address, snap0.gst_business_name], [shown.address, shown.gstBusinessName]);
  r.info("M2-F9f", `old sale line name now shows as: "${shown.lines?.[1]?.productName}" (sold as "Notebook")`);
}
{
  const s2 = await sell(main, [{ variantId: V.NB100, quantity: 1 }], "40.00");
  const shown = s2.body;
  r.eq("M2-F9g", "new sale carries the new address and business name", ["99 New Road, Chennai, Tamil Nadu 600001", "QA Traders Renamed Pvt Ltd"], [shown?.address, shown?.gstBusinessName]);
}
// 4. GST switched off on Main: new bills have no tax and no GSTIN; old sale keeps it; then back on.
await owner.raw("PUT", `/stores/${main}/gst`, { enabled: false, gstin: seed.mainGstin, businessName: "QA Traders Renamed Pvt Ltd", address: "", addressSame: true });
{
  const p = await preview(main, [{ variantId: V.RICE1, quantity: 1 }, { variantId: V.NB100, quantity: 1 }]);
  r.eq("M2-F9h", "GST off: Rice 70 + Notebook 40 = 110.00, tax 0", ["110.00", "0.00"], [p.body?.total, p.body?.tax]);
  const s = await sell(main, [{ variantId: V.MILK, quantity: 1 }], "30.00");
  r.eq("M2-F9i", "GST-off sale has no GSTIN", null, one(`SELECT gstin FROM sales WHERE id = ${q(s.body?.id)}`)?.gstin ?? null);
}
await owner.raw("PUT", `/stores/${main}/gst`, { enabled: true, gstin: seed.mainGstin, businessName: "QA Traders Private Limited", address: "", addressSame: true });
const kept = one(`SELECT gstin_enabled_kept FROM (SELECT gstin AS gstin_enabled_kept FROM stores WHERE id = ${q(main)}) x`);
r.eq("M2-F9j", "GSTIN kept while GST was off, back on now", seed.mainGstin, kept?.gstin_enabled_kept);
// Put Rice back to the seed price for later modules.
await owner.raw("PUT", `/variants/${V.RICE1}`, { name: prod.name, sku: prod.sku, basePrice: 60, gstRate: 5, gstIncluded: false });
await owner.raw("PUT", `/products/${sellable.id}`, { name: "Notebook", categoryId: sellable.category_id, hsnCode: "4820" });

// ---------- What can be sold ----------
// Variant switched off.
await owner.raw("PUT", `/variants/${V.PENK}/status`, { deactivated: true });
refused("M2-S1", "selling a switched-off variant", await preview(main, [{ variantId: V.PENK, quantity: 1 }]));
await owner.raw("PUT", `/variants/${V.PENK}/status`, { deactivated: false });
accepted("M2-S1b", "variant sells again once switched back on", await preview(main, [{ variantId: V.PENK, quantity: 1 }]));
// Product archived.
const penSellable = one(`SELECT sellable_id FROM variants WHERE id = ${q(V.PENB)}`).sellable_id;
await owner.raw("PUT", `/products/${penSellable}/status`, { archived: true });
refused("M2-S2", "selling an archived product", await preview(main, [{ variantId: V.PENB, quantity: 1 }]));
await owner.raw("PUT", `/products/${penSellable}/status`, { archived: false });
accepted("M2-S2b", "archived product restored and sells again", await preview(main, [{ variantId: V.PENB, quantity: 1 }]));
// Catalogue item switched off.
const bisSellable = one(`SELECT sellable_id FROM variants WHERE id = ${q(V.BIS)}`).sellable_id;
await owner.raw("PUT", `/catalogue/items/${bisSellable}/enabled`, { enabled: false });
const bisOff = await preview(main, [{ variantId: V.BIS, quantity: 1 }]);
await owner.raw("PUT", `/catalogue/items/${bisSellable}/enabled`, { enabled: true });
refused("M2-S3", "selling an item switched off in the catalogue", bisOff);
// New product not yet in the catalogue; then added; then appears for the till and in stock and purchase lists.
const created = await owner.raw("POST", "/products", { storeId: main, name: "Eraser", categoryId: seed.categories.stationery, variants: [{ name: "Eraser", sku: "ERASER", basePrice: 5, gstRate: 18, gstIncluded: true, unitId: seed.units.pcs, openingQuantity: 30, openingUnitCost: 2 }], openingStockDate: "2026-12-01" });
accepted("M2-S4", "new product with opening stock created", created);
const eraser = one(`SELECT id, sellable_id FROM variants WHERE sku = 'ERASER'`);
{
  const p = await preview(main, [{ variantId: eraser.id, quantity: 1 }]);
  r.info("M2-S4b", `new product before adding to catalogue: ${p.status < 300 ? "sellable" : `not sellable (${p.body?.error})`}`);
  const stock = await owner.get(`/stock/current?storeId=${main}`);
  r.eq("M2-S4c", "new product shows in current stock with its opening 30", 30, stock.find((x) => x.variantId === eraser.id)?.onHand);
  const lookup = await owner.raw("GET", `/lookups/purchase-products?storeId=${main}`);
  r.eq("M2-S4d", "new product offered when buying stock", true, JSON.stringify(lookup.body).includes("Eraser"));
  const ob = one(`SELECT b.received_quantity, b.unit_cost, (SELECT count(*) FROM stock_movements m WHERE m.batch_id = b.id) AS moves FROM inventory_batches b WHERE b.variant_id = ${q(eraser.id)}`);
  r.eq("M2-S4e", "opening stock = one batch of 30 at cost 2 with one movement", ["30", "2", 1], [String(Number(ob?.received_quantity)), String(Number(ob?.unit_cost)), Number(ob?.moves)]);
  await owner.raw("POST", "/catalogue/import", { storeId: main, sellableIds: [eraser.sellable_id] });
  const p2 = await preview(main, [{ variantId: eraser.id, quantity: 1 }]);
  r.eq("M2-S4f", "after adding to catalogue it sells at 5.00 (18% included)", "5.00", p2.body?.total);
  const till = await owner.raw("GET", `/till/items?storeId=${main}`);
  r.eq("M2-S4g", "it is offered to the till", true, JSON.stringify(till.body).includes("ERASER"));
}
// Duplicate SKU: same store, and the other store.
refused("M2-S5", "a second product with SKU RICE1 in the same store", await owner.raw("POST", "/products", { storeId: main, name: "Rice copy", categoryId: seed.categories.grocery, variants: [{ name: "x", sku: "RICE1", basePrice: 1, unitId: seed.units.pcs }] }));
{
  const res = await owner.raw("POST", "/products", { storeId: branch, name: "Rice same sku", categoryId: seed.categories.brGrocery, variants: [{ name: "x", sku: "RICE1", basePrice: 1, unitId: seed.units.pcs }] });
  r.info("M2-S5b", `same SKU RICE1 in the other store: ${res.status < 300 ? "allowed" : `refused (${res.body?.error})`}`);
}
// Made-to-order item: no stock, sells, can't be returned (checked in M4).
const mto = await owner.raw("POST", "/catalogue/items", { storeId: main, name: "Gift wrap", categoryId: seed.categories.stationery, pricing: "fixed", price: 20, gstRate: 18, gstIncluded: true });
accepted("M2-S6", "made-to-order item 'Gift wrap' created", mto);
const wrapV = one(`SELECT v.id FROM variants v JOIN sellables s ON s.id = v.sellable_id WHERE s.name = 'Gift wrap'`)?.id;
{
  const s = await sell(main, [{ variantId: wrapV, quantity: 3 }, { variantId: V.MILK, quantity: 1 }], "90.00");
  accepted("M2-S6b", "made-to-order sells with no stock (3 x 20 + milk 30 = 90)", s);
}
// Custom-priced item.
const custom = await owner.raw("POST", "/catalogue/items", { storeId: main, name: "Loose item", categoryId: seed.categories.grocery, pricing: "custom", gstRate: 0 });
const customV = one(`SELECT v.id FROM variants v JOIN sellables s ON s.id = v.sellable_id WHERE s.name = 'Loose item'`)?.id;
if (custom.status < 300 && customV) {
  const p = await preview(main, [{ variantId: customV, quantity: 2, customPrice: 12.5 }]);
  r.eq("M2-S7", "custom-priced item: 2 x 12.50 = 25.00", "25.00", p.body?.total);
  const p0 = await preview(main, [{ variantId: customV, quantity: 1 }]);
  r.info("M2-S7b", `custom-priced item with no price given: ${p0.status} ${p0.body?.error ?? p0.body?.total}`);
} else r.info("M2-S7", `custom item not created: ${custom.body?.error}`);

// ---------- Payment methods and accounts ----------
const upi = seed.methods["UPI@global"];
await owner.raw("PUT", `/payment-methods/${upi}/status`, { disabled: true });
refused("M2-P1", "sale paid by a switched-off method (UPI)", await owner.raw("POST", "/sales", { storeId: main, id: newId(), lines: [{ variantId: V.MILK, quantity: 1 }], expectedTotal: "30.00", payments: [{ paymentMethodId: upi, amount: "30.00" }] }));
const opts = await owner.get(`/sales/payment-options?storeId=${main}`);
r.eq("M2-P1b", "switched-off UPI not offered at the point of sale", false, JSON.stringify(opts).includes(upi));
await owner.raw("PUT", `/payment-methods/${upi}/status`, { disabled: false });
// Re-link UPI to QA Bank: new sales land there, old ones stay where they were.
const bankBefore = Number(one(`SELECT balance FROM payment_accounts WHERE id = ${q(seed.bankAccountId)}`).balance);
await owner.raw("PUT", `/payment-methods/${upi}/account`, { accountId: seed.bankAccountId });
await owner.raw("POST", "/sales", { storeId: main, id: newId(), lines: [{ variantId: V.MILK, quantity: 1 }], expectedTotal: "30.00", payments: [{ paymentMethodId: upi, amount: "30.00" }] });
r.eq("M2-P2", "after re-linking UPI to QA Bank, a ₹30 UPI sale lands in QA Bank", (bankBefore + 30).toFixed(2), Number(one(`SELECT balance FROM payment_accounts WHERE id = ${q(seed.bankAccountId)}`).balance).toFixed(2));
await owner.raw("PUT", `/payment-methods/${upi}/account`, { accountId: seed.accounts["main@global"] });
// Account switched off while a method still points at it.
const off = await owner.raw("PUT", `/accounts/${seed.accounts["main@global"]}/status`, { disabled: true });
r.info("M2-P3", `switching off Main account while Card/UPI/Bank point to it: ${off.status < 300 ? "allowed" : `refused (${off.body?.error})`}`);
if (off.status < 300) {
  const s = await owner.raw("POST", "/sales", { storeId: main, id: newId(), lines: [{ variantId: V.MILK, quantity: 1 }], expectedTotal: "30.00", payments: [{ paymentMethodId: seed.methods["CARD@global"], amount: "30.00" }] });
  r.info("M2-P3b", `card sale while its account is off: ${s.status} ${s.body?.error ?? "saved"}`);
  await owner.raw("PUT", `/accounts/${seed.accounts["main@global"]}/status`, { disabled: false });
}
// Opening balance edit after money has moved.
const ob = await owner.raw("PUT", `/accounts/${seed.bankAccountId}`, { name: "QA Bank", openingBalance: 5 });
r.info("M2-P4", `changing QA Bank's opening balance after it was used: ${ob.status < 300 ? "allowed" : `refused (${ob.body?.error})`}`);

// ---------- Units, categories, customers, suppliers ----------
refused("M2-U1", "deleting the Kilograms unit while Sugar uses it", await owner.raw("DELETE", `/units/${seed.units.kg}`));
refused("M2-C1", "deleting the Grocery category while products use it", await owner.raw("DELETE", `/categories/${seed.categories.grocery}`));
refused("M2-K1", "a second customer with Priya's phone number", await owner.raw("POST", "/customers", { name: "Priya 2", phone: "9840000201" }));
{
  const res = await owner.raw("POST", "/customers", { name: "Priya 3", phone: "+91 98400 00201" });
  if (res.status < 300) r.bug("M2-K1b", "same phone written as +91 98400 00201 creates a duplicate customer", "refused as the same phone", "accepted");
  else r.pass("M2-K1b", `+91 format of an existing phone refused (${res.body?.error})`);
}
await owner.raw("PUT", `/customers/${seed.customers.anita}/status`, { archived: true });
refused("M2-K2", "sale to an archived customer", await owner.raw("POST", "/sales", { storeId: main, id: newId(), customerId: seed.customers.anita, lines: [{ variantId: V.MILK, quantity: 1 }], expectedTotal: "30.00", payments: cash(main, "30.00") }));
await owner.raw("PUT", `/customers/${seed.customers.anita}/status`, { archived: false });
refused("M2-V1", "supplier with an invalid GSTIN", await owner.raw("POST", "/suppliers", { name: "Bad GST Supplier", taxId: "33ABCDE1234F1Z9" }));

// ---------- Store switched off ----------
const sus = await owner.raw("PUT", `/stores/${branch}/status`, { status: "suspended" });
if (sus.status < 300) {
  refused("M2-ST1", "selling in a suspended store", await sell(branch, [{ variantId: V.BRPEN, quantity: 1 }], "11.80"));
  const stores = await owner.get("/stores");
  r.eq("M2-ST2", "suspended store hidden from the store switcher", false, JSON.stringify(stores).includes(branch));
  await owner.raw("PUT", `/stores/${branch}/status`, { status: "active" });
} else r.info("M2-ST1", `store can't be suspended: ${sus.body?.error}`);

printTieouts(databaseTieouts(seed.tenantId));
writeFileSync(new URL("../results/m2-setup.json", import.meta.url), JSON.stringify(r.items, null, 2));
console.log(`\nM2 done: ${r.items.length} checks, ${r.items.filter((i) => i.verdict === "BUG").length} bugs`);
