// Builds the test business on the test API (port 4100), the same way an owner would in admin.
// Run after qa/reset-db.sh. Writes every id the flows need to qa/results/seed.json.
import { writeFileSync } from "node:fs";
import { Session } from "./lib/api.mjs";
import { rows, q } from "./lib/db.mjs";
import { gstin } from "./lib/gstin.mjs";

export const PASSWORDS = {
  owner: "QaOwner#2026",
  manager: "QaManager#2026",
  cashier: "QaCashier#2026",
};


const platform = new Session("platform");
await platform.signIn("qa-platform@zenzoo.test", "QaPlatform#2026");
const tenant = await platform.post("/platform-admin/tenants", {
  ownerEmail: "qa-owner@zenzoo.test",
  ownerPassword: PASSWORDS.owner,
  ownerFirstName: "Qa",
  ownerLastName: "Owner",
  tenantName: "QA Traders",
  tenantSlug: "qa-traders",
  storeName: "Main",
  storeCode: "main",
});

const owner = new Session("owner");
await owner.signIn("qa-owner@zenzoo.test", PASSWORDS.owner);

// --- Stores: Main (Tamil Nadu, GST on) and Branch (Karnataka, GST off) ---
const mainId = tenant.storeId;
await owner.put(`/stores/${mainId}`, {
  name: "Main",
  addressLine1: "12 Anna Salai",
  addressLine2: "T Nagar",
  city: "Chennai",
  stateCode: "33",
  pinCode: "600017",
  phone: "9840000001",
  email: "main@qatraders.test",
});
const mainGstin = gstin("33", "AABCQ1234F");
await owner.put(`/stores/${mainId}/gst`, {
  enabled: true,
  gstin: mainGstin,
  businessName: "QA Traders Private Limited",
  address: "",
  addressSame: true,
});
const branch = await owner.post("/stores", {
  name: "Branch",
  code: "branch",
  type: "retail",
  addressLine1: "4 MG Road",
  addressLine2: "",
  city: "Bengaluru",
  stateCode: "29",
  pinCode: "560001",
  phone: "9840000002",
  email: "",
});
const branchId = branch.id ?? branch.store?.id;

// --- Roles and users ---
const all = (level) =>
  Object.fromEntries(
    ["dashboard", "stocks", "catalogue", "vendors", "purchases", "expenses", "pos", "sales", "customers", "settings", "users", "accounts"].map((a) => [a, level]),
  );
const managerRole = await owner.post("/roles", {
  name: "Manager",
  description: "Runs the shop day to day; no users or settings changes.",
  permissions: { ...all("delete"), users: "none", settings: "view" },
});
const cashierRole = await owner.post("/roles", {
  name: "Cashier",
  description: "Bills customers and takes payments.",
  permissions: { ...all("none"), pos: "edit", sales: "view", customers: "edit" },
});
const manager = await owner.post("/users", {
  name: "Meera Manager",
  email: "qa-manager@zenzoo.test",
  phone: "9840000011",
  roleId: managerRole.id,
  password: PASSWORDS.manager,
});
const cashier = await owner.post("/users", {
  name: "Kumar Cashier",
  email: "qa-cashier@zenzoo.test",
  phone: "9840000012",
  roleId: cashierRole.id,
  password: PASSWORDS.cashier,
});

// --- Money: a bank account with opening money, shared by both stores ---
const bank = await owner.post("/accounts", {
  storeId: mainId,
  name: "QA Bank",
  code: "qa-bank",
  openingBalance: 100000,
  scope: "global",
});

// --- Units and categories ---
const units = await owner.get("/units");
const pcs = units.find((u) => u.code === "pcs").id;
const kg = units.find((u) => u.code === "kg").id;
const cat = async (storeId, name) => (await owner.post("/categories", { storeId, name })).id;
const grocery = await cat(mainId, "Grocery");
const stationery = await cat(mainId, "Stationery");
const brGrocery = await cat(branchId, "Grocery");
const brStationery = await cat(branchId, "Stationery");

// --- Products (opening stock on 1 Dec 2026). Price, rate, included? ---
const opening = "2026-12-01";
const product = (storeId, name, categoryId, variants, hsnCode = null) =>
  owner.post("/products", { storeId, name, categoryId, hsnCode, openingStockDate: opening, variants });
const v = (name, sku, basePrice, gstRate, gstIncluded, unitId, openingQuantity, openingUnitCost) => ({
  name,
  sku,
  basePrice,
  gstRate,
  gstIncluded,
  unitId,
  ...(openingQuantity ? { openingQuantity, openingUnitCost } : {}),
});

await product(mainId, "Rice", grocery, [
  v("1 kg", "RICE1", 60, 5, false, pcs, 50, 45),
  v("5 kg", "RICE5", 290, 5, false, pcs, 20, 220),
], "1006");
await product(mainId, "Notebook", stationery, [v("Notebook", "NB100", 40, 12, true, pcs, 100, 25)], "4820");
await product(mainId, "Pen", stationery, [
  v("Blue", "PENB", 10, 18, false, pcs, 200, 6),
  v("Black", "PENK", 10, 18, false, pcs, 200, 6),
], "9608");
await product(mainId, "Biscuit", grocery, [v("Biscuit", "BIS", 25, 18, true, pcs, 80, 18)], "1905");
await product(mainId, "Milk", grocery, [v("Milk 1 L", "MILK", 30, 0, false, pcs, 40, 26)], "0401");
await product(mainId, "Sugar", grocery, [v("Sugar", "SUGAR", 45, 5, false, kg, 25.5, 38)], "1701");
await product(mainId, "Soap", grocery, [v("Soap", "SOAP", 35, 18, false, pcs)], "3401");

await product(branchId, "Rice", brGrocery, [v("1 kg", "BRRICE1", 62, 5, false, pcs, 30, 45)]);
await product(branchId, "Notebook", brStationery, [v("Notebook", "BRNB", 40, 12, true, pcs, 50, 25)]);
await product(branchId, "Pen", brStationery, [v("Pen", "BRPEN", 10, 18, false, pcs, 100, 6)]);

// --- Catalogue: a product can be sold only once it is in its store's catalogue ---
for (const storeId of [mainId, branchId]) {
  const ids = rows(`SELECT id FROM sellables WHERE store_id = ${q(storeId)}`).map((r) => r.id);
  await owner.post("/catalogue/import", { storeId, sellableIds: ids });
}

// --- Suppliers and customers ---
const supplier = async (name, phone) => (await owner.post("/suppliers", { name, phone })).id;
const suppliers = {
  grains: await supplier("Sri Grains Wholesale", "9840000101"),
  paper: await supplier("Paper House", "9840000102"),
  fmcg: await supplier("FMCG Distributors", "9840000103"),
};
const customer = async (name, phone) => (await owner.post("/customers", { name, phone })).id;
const customers = {
  priya: await customer("Priya", "9840000201"),
  ravi: await customer("Ravi", "9840000202"),
  anita: await customer("Anita", "9840000203"),
};

// --- Ids the flows need, read back from the database ---
const variants = Object.fromEntries(
  rows(`SELECT v.sku, v.id, v.store_id FROM variants v WHERE v.tenant_id = ${q(tenant.tenantId)}`).map((r) => [r.sku, r.id]),
);
const methods = Object.fromEntries(
  rows(`SELECT code, coalesce(store_id::text, 'global') AS store, id FROM payment_methods WHERE tenant_id = ${q(tenant.tenantId)}`).map(
    (r) => [`${r.code}@${r.store === "global" ? "global" : r.store === mainId ? "main" : r.store === branchId ? "branch" : r.store}`, r.id],
  ),
);
const accounts = Object.fromEntries(
  rows(`SELECT code, coalesce(store_id::text, 'global') AS store, id FROM payment_accounts WHERE tenant_id = ${q(tenant.tenantId)}`).map(
    (r) => [`${r.code}@${r.store === "global" ? "global" : r.store === mainId ? "main" : r.store === branchId ? "branch" : r.store}`, r.id],
  ),
);

const seed = {
  tenantId: tenant.tenantId,
  stores: { main: mainId, branch: branchId },
  mainGstin,
  users: {
    owner: { email: "qa-owner@zenzoo.test", password: PASSWORDS.owner, id: tenant.userId },
    manager: { email: "qa-manager@zenzoo.test", password: PASSWORDS.manager, id: manager.id },
    cashier: { email: "qa-cashier@zenzoo.test", password: PASSWORDS.cashier, id: cashier.id },
  },
  roles: { manager: managerRole.id, cashier: cashierRole.id },
  bankAccountId: bank.id,
  units: { pcs, kg },
  categories: { grocery, stationery, brGrocery, brStationery },
  variants,
  methods,
  accounts,
  suppliers,
  customers,
};
writeFileSync(new URL("./results/seed.json", import.meta.url), JSON.stringify(seed, null, 2));
console.log(JSON.stringify(seed, null, 2));
