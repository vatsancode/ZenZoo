// Smoke test of the kit: one admin sale in the GST store, then every tie-out.
import { newId } from "../lib/api.mjs";
import { seed, signedIn, Results } from "../lib/context.mjs";
import { databaseTieouts, printTieouts, t4Customers } from "../lib/tieouts.mjs";

const r = new Results("smoke");
const owner = await signedIn("owner");
const store = seed.stores.main;

// 2 x Rice 1 kg (60, 5% on top), 1 x Notebook (40, 12% included), 10% off the bill.
const sale = {
  storeId: store,
  lines: [
    { variantId: seed.variants.RICE1, quantity: 2 },
    { variantId: seed.variants.NB100, quantity: 1 },
  ],
  billDiscount: { type: "percent", value: 10 },
};
const preview = await owner.raw("POST", "/till/preview", sale);
console.log("preview", preview.status, JSON.stringify(preview.body).slice(0, 600));

const total = preview.body?.total ?? preview.body?.cart?.total;
const id = newId();
const saved = await owner.raw("POST", "/sales", {
  ...sale,
  id,
  expectedTotal: total,
  customerId: seed.customers.priya,
  payments: [{ paymentMethodId: seed.methods["CASH@main"], amount: total }],
});
console.log("sale", saved.status, JSON.stringify(saved.body).slice(0, 900));
r.eq("SMOKE-1", "admin sale saved", 201, saved.status);

printTieouts([...databaseTieouts(seed.tenantId), await t4Customers(owner, seed.tenantId, Object.values(seed.customers))]);
