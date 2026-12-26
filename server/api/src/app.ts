// Must come before any route is registered: it makes Express 4 pass a failure from an async route
// on to the error handler at the end of createApp(), instead of letting it stop the server.
import "express-async-errors";
import cors from "cors";
import express, {
  type ErrorRequestHandler,
  type Express,
  type Request,
  type Response,
} from "express";
import type { CapabilityResult } from "@zenzoo/types";
import { requirePlatformAdmin } from "./auth/platform-admin";
import { requireTenantUser } from "./auth/requireTenantUser";
import { getActor } from "./auth/actor";
import { failedTokenLimiter, tokenLimiter } from "./mcp/rateLimit";
import { handleMcpPost, methodNotAllowed } from "./mcp/server";
import { registerOauthRoutes } from "./oauth/routes";
import { registerPosRoutes } from "./pos/routes";
import { registerTillSignIn } from "./pos/tillSignIn";
import { registerCatalogueSync } from "./pos/catalogueSync";
import { registerCustomerSync } from "./pos/customerSync";
import { registerPaymentMethodSync } from "./pos/paymentMethodSync";
import { registerSalesUpload } from "./pos/salesUpload";
import { registerKitchen } from "./pos/kitchen";
import { signIn } from "./auth/signIn";
import { negativeBalanceAllowed } from "./shared/negativeBalance";
import { SESSION_COOKIE_NAME } from "./auth/session";
import { listTenants } from "./modules/platform/listTenants";
import { provisionTenant, type ProvisionTenantInput } from "./modules/platform/provisionTenant";
import { resetTenantOwnerPassword } from "./modules/platform/resetTenantOwnerPassword";
import { updateTenantOwnerEmail } from "./modules/platform/updateTenantOwnerEmail";
import {
  lookupAccounts,
  lookupCategories,
  lookupCustomers,
  lookupPaymentMethods,
  lookupSuppliers,
  lookupUnits,
} from "./capabilities/reads/lookups";
import { getDashboard } from "./capabilities/reads/getDashboard";
import { getGstReport } from "./capabilities/reads/getGstReport";
import {
  getCustomerSalesInsights,
  listCustomerSales,
} from "./capabilities/reads/listCustomerSales";
import { lookupPurchasableProducts } from "./capabilities/reads/lookupPurchasableProducts";
import { createPurchaseVariant } from "./capabilities/actions/createPurchaseVariant";
import { listRoles } from "./capabilities/reads/listRoles";
import { createRole } from "./capabilities/actions/createRole";
import { updateRole } from "./capabilities/actions/updateRole";
import { deleteRole } from "./capabilities/actions/deleteRole";
import { listUsers } from "./capabilities/reads/listUsers";
import { getCurrentUser } from "./modules/self/getCurrentUser";
import { listMyStores } from "./modules/self/listMyStores";
import { createUser } from "./capabilities/actions/createUser";
import { updateUser } from "./capabilities/actions/updateUser";
import { setUserStatus } from "./capabilities/actions/setUserStatus";
import { resetUserPassword } from "./capabilities/actions/resetUserPassword";
import { listCategories } from "./capabilities/reads/listCategories";
import { createCategory } from "./capabilities/actions/createCategory";
import { renameCategory } from "./capabilities/actions/renameCategory";
import { deleteCategory } from "./capabilities/actions/deleteCategory";
import { listProducts } from "./capabilities/reads/listProducts";
import { createProduct } from "./capabilities/actions/createProduct";
import { updateProduct } from "./capabilities/actions/updateProduct";
import { setProductStatus } from "./capabilities/actions/setProductStatus";
import { setProductUnit } from "./capabilities/actions/setProductUnit";
import { createVariant } from "./capabilities/actions/createVariant";
import { updateVariant } from "./capabilities/actions/updateVariant";
import { setVariantStatus } from "./capabilities/actions/setVariantStatus";
import { listSuppliers } from "./capabilities/reads/listSuppliers";
import { getSupplier } from "./capabilities/reads/getSupplier";
import { createSupplier } from "./capabilities/actions/createSupplier";
import { updateSupplier } from "./capabilities/actions/updateSupplier";
import { setSupplierStatus } from "./capabilities/actions/setSupplierStatus";
import { listPurchases } from "./capabilities/reads/listPurchases";
import { getVariantStockSummary } from "./capabilities/reads/getVariantStockSummary";
import { listStockPage } from "./capabilities/reads/listStockPage";
import { getProductStock } from "./capabilities/reads/getProductStock";
import { listStockMovementsPage } from "./capabilities/reads/listStockMovementsPage";
import { getPurchasesSummary } from "./capabilities/reads/getPurchasesSummary";
import { getPurchase } from "./capabilities/reads/getPurchase";
import { createPurchase } from "./capabilities/actions/createPurchase";
import { recordReceivedPurchase } from "./capabilities/actions/recordReceivedPurchase";
import { updatePurchase } from "./capabilities/actions/updatePurchase";
import { setPurchaseStatus } from "./capabilities/actions/setPurchaseStatus";
import { receivePurchase } from "./capabilities/actions/receivePurchase";
import { listInventoryBatches } from "./capabilities/reads/listInventoryBatches";
import { recordStockMovement } from "./capabilities/actions/recordStockMovement";
import { listAccounts } from "./capabilities/reads/listAccounts";
import { createAccount } from "./capabilities/actions/createAccount";
import { createStore } from "./capabilities/actions/createStore";
import { updateStore } from "./capabilities/actions/updateStore";
import { setStoreStatus } from "./capabilities/actions/setStoreStatus";
import { setStoreGst } from "./capabilities/actions/setStoreGst";
import { setStoreKitchen } from "./capabilities/actions/setStoreKitchen";
import { createPosDevice } from "./capabilities/actions/createPosDevice";
import { revokePosDevice } from "./capabilities/actions/revokePosDevice";
import { rePairPosDevice } from "./capabilities/actions/rePairPosDevice";
import { renamePosDevice } from "./capabilities/actions/renamePosDevice";
import { regeneratePairingCode } from "./capabilities/actions/regeneratePairingCode";
import { listPosDevices } from "./capabilities/reads/listPosDevices";
import { setTillPin } from "./capabilities/actions/setTillPin";
import { getTillPinStatus } from "./capabilities/reads/getTillPinStatus";
import { listStoreTypes } from "./modules/self/listStoreTypes";
import { updateAccount } from "./capabilities/actions/updateAccount";
import { setAccountStatus } from "./capabilities/actions/setAccountStatus";
import { listTransfers } from "./capabilities/reads/listTransfers";
import { createTransfer } from "./capabilities/actions/createTransfer";
import { addMoneyIn } from "./capabilities/actions/addMoneyIn";
import { listPaymentMethods } from "./capabilities/reads/listPaymentMethods";
import { createPaymentMethod } from "./capabilities/actions/createPaymentMethod";
import { setPaymentMethodStatus } from "./capabilities/actions/setPaymentMethodStatus";
import { renamePaymentMethod } from "./capabilities/actions/renamePaymentMethod";
import { setPaymentMethodAccount } from "./capabilities/actions/setPaymentMethodAccount";
import { createPurchasePayment } from "./capabilities/actions/createPurchasePayment";
import { listPurchasePayments } from "./capabilities/reads/listPurchasePayments";
import { listUnits } from "./capabilities/reads/listUnits";
import { createUnit } from "./capabilities/actions/createUnit";
import { setUnitStatus } from "./capabilities/actions/setUnitStatus";
import { deleteUnit } from "./capabilities/actions/deleteUnit";
import { updateUnit } from "./capabilities/actions/updateUnit";
import { listAccountLedger } from "./capabilities/reads/listAccountLedger";
import { reorderUnits } from "./capabilities/actions/reorderUnits";
import { resetUnitOrder } from "./capabilities/actions/resetUnitOrder";
import { reorderPaymentMethods } from "./capabilities/actions/reorderPaymentMethods";
import { resetPaymentMethodOrder } from "./capabilities/actions/resetPaymentMethodOrder";
import { listExpenseCategories } from "./capabilities/reads/listExpenseCategories";
import { createExpenseCategory } from "./capabilities/actions/createExpenseCategory";
import { renameExpenseCategory } from "./capabilities/actions/renameExpenseCategory";
import { deleteExpenseCategory } from "./capabilities/actions/deleteExpenseCategory";
import { getExpensesSummary, listExpenses } from "./capabilities/reads/listExpenses";
import type { ExpenseFilterInput } from "./capabilities/expenses/expenseFilter";
import { createExpense } from "./capabilities/actions/createExpense";
import { updateExpense } from "./capabilities/actions/updateExpense";
import { payExpense } from "./capabilities/actions/payExpense";
import { deleteExpense } from "./capabilities/actions/deleteExpense";
import { listCatalogue } from "./capabilities/reads/listCatalogue";
import { listTillItems } from "./capabilities/reads/listTillItems";
import { previewSale } from "./capabilities/reads/previewSale";
import { createSale } from "./capabilities/actions/createSale";
import { createSaleReturn } from "./capabilities/actions/createSaleReturn";
import { voidSale } from "./capabilities/actions/voidSale";
import { getSalesSummary, listSales } from "./capabilities/reads/listSales";
import type { SalesFilterInput } from "./capabilities/sales/salesFilter";
import { getSale } from "./capabilities/reads/getSale";
import {
  checkSaleFlag,
  countSaleAttention,
  getVariantOwed,
  listHeldSaleChoices,
  listSaleAttention,
  retryHeldSale,
  settleHeldSale,
} from "./capabilities/sales/attention";
import {
  listCustomerPaymentOptions,
  listSaleRefundOptions,
  listTillPaymentOptions,
} from "./capabilities/reads/listTillPaymentOptions";
import { listCustomers } from "./capabilities/reads/listCustomers";
import { listCustomerPayments } from "./capabilities/reads/listCustomerPayments";
import { listCustomerStatement } from "./capabilities/reads/listCustomerStatement";
import { receiveCustomerPayment } from "./capabilities/actions/receiveCustomerPayment";
import { listTillCustomers } from "./capabilities/reads/listTillCustomers";
import { getCustomer } from "./capabilities/reads/getCustomer";
import { createCustomer } from "./capabilities/actions/createCustomer";
import { quickAddCustomer } from "./capabilities/actions/quickAddCustomer";
import { updateCustomer } from "./capabilities/actions/updateCustomer";
import { setCustomerStatus } from "./capabilities/actions/setCustomerStatus";
import { listCatalogueCandidates } from "./capabilities/reads/listCatalogueCandidates";
import { getCatalogueSettings } from "./capabilities/reads/getCatalogueSettings";
import { addToCatalogue } from "./capabilities/actions/addToCatalogue";
import { setCatalogueItemEnabled } from "./capabilities/actions/setCatalogueItemEnabled";
import { removeFromCatalogue } from "./capabilities/actions/removeFromCatalogue";
import { setCatalogueAutoImport } from "./capabilities/actions/setCatalogueAutoImport";
import { createMadeToOrderItem } from "./capabilities/actions/createMadeToOrderItem";
import { updateMadeToOrderItem } from "./capabilities/actions/updateMadeToOrderItem";
import { deleteMadeToOrderItem } from "./capabilities/actions/deleteMadeToOrderItem";

const CAPABILITY_FAILURE_STATUS: Record<string, number> = {
  NOT_FOUND: 404,
  VALIDATION_ERROR: 400,
  PERMISSION_DENIED: 403,
  POLICY_VIOLATION: 409,
  CONFLICT: 409,
  INTERNAL_ERROR: 400,
};

const REQUIRED_FIELD_LABELS: Record<keyof ProvisionTenantInput, string> = {
  ownerEmail: "owner email",
  ownerPassword: "owner password",
  ownerFirstName: "owner first name",
  ownerLastName: "owner last name",
  tenantName: "business name",
  tenantSlug: "business web name",
  storeName: "shop name",
  storeCode: "shop code",
};

/** Sends a capability's result as the route's response - 2xx with its data, or the matching status with { error: message } on failure. */
function sendCapabilityResult<T>(
  res: Response,
  result: CapabilityResult<T>,
  successStatus = 200,
): void {
  if (result.ok) {
    res.status(successStatus).json(result.data);
    return;
  }
  res
    .status(CAPABILITY_FAILURE_STATUS[result.error.code] ?? 400)
    .json({ error: result.error.message });
}

const REQUIRED_FIELDS: (keyof ProvisionTenantInput)[] = [
  "ownerEmail",
  "ownerPassword",
  "ownerFirstName",
  "ownerLastName",
  "tenantName",
  "tenantSlug",
  "storeName",
  "storeCode",
];

/** The Sales list's filter from a query string; methods and accounts come comma-separated. */
function salesFilterFrom(query: Request["query"], storeId: string): SalesFilterInput {
  const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : undefined);
  const list = (value: unknown) =>
    (text(value) ?? "")
      .split(",")
      .map((part) => part.trim())
      .filter((part) => part !== "");
  return {
    storeId,
    q: text(query.q),
    from: text(query.from),
    to: text(query.to),
    methods: list(query.methods),
    accounts: list(query.accounts),
    // One "category" per name, as a name can hold a comma.
    categories: [query.category].flat().filter((name): name is string => typeof name === "string"),
    includeVoided: query.includeVoided === "true",
    timeZone: text(query.timeZone),
  };
}

/** The Expenses page's filters from the address: comma lists for categories and accounts. */
function expenseFilterFrom(query: Request["query"], storeId: string): ExpenseFilterInput {
  const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : undefined);
  const list = (value: unknown) =>
    (text(value) ?? "")
      .split(",")
      .map((part) => part.trim())
      .filter((part) => part !== "");
  return {
    storeId,
    q: text(query.q),
    type: text(query.type) as ExpenseFilterInput["type"],
    status: text(query.status) as ExpenseFilterInput["status"],
    from: text(query.from),
    to: text(query.to),
    categories: list(query.categories),
    accounts: list(query.accounts),
    timeZone: text(query.timeZone),
  };
}

const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN ?? "http://localhost:3000";

export function createApp(): Express {
  const app = express();
  // Behind a proxy or load balancer every request arrives from the proxy's address, so rate limits
  // would count all tills together. Set TRUST_PROXY_HOPS to how many proxies sit in front of this
  // server (usually 1) so Express reads each till's real address. Leave it unset locally.
  const proxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
  if (Number.isInteger(proxyHops) && proxyHops > 0) app.set("trust proxy", proxyHops);
  // credentials: true + an explicit origin (never "*") is required for the
  // browser to send/receive the session cookie across the admin app's
  // origin (port 3000) and this API's origin (port 4000) in dev.
  const adminCors = cors({ origin: FRONTEND_ORIGIN, credentials: true });
  // The till's browser preview (Expo web, port 8081) calls /pos/*. It sends a Bearer token, not the
  // admin cookie, so it gets its own origin list and no credentials. A real tablet app isn't a
  // browser and ignores CORS. Set POS_ORIGINS (comma separated) for any other preview address.
  const posCors = cors({
    origin: (process.env.POS_ORIGINS ?? "http://localhost:8081").split(",").map((o) => o.trim()),
  });
  app.use("/pos", posCors);
  app.use((req, res, next) => (req.path.startsWith("/pos/") ? next() : adminCors(req, res, next)));
  // Before express.json(): an upload needs a larger limit, and only after the till is checked.
  registerSalesUpload(app);
  app.use(express.json());
  // Admin only: the till's routes never carry the confirmation.
  app.use((req, _res, next) => {
    const allowed = !req.path.startsWith("/pos/") && req.get("x-allow-negative") === "1";
    negativeBalanceAllowed.run(allowed, next);
  });

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.post("/mcp", failedTokenLimiter, tokenLimiter, handleMcpPost);
  app.get("/mcp", methodNotAllowed);
  app.delete("/mcp", methodNotAllowed);
  registerOauthRoutes(app);
  registerPosRoutes(app);
  registerTillSignIn(app);
  registerCatalogueSync(app);
  registerCustomerSync(app);
  registerPaymentMethodSync(app);
  registerKitchen(app);

  app.post("/auth/sign-in", async (req, res) => {
    const { email, password } = req.body as Partial<{ email: string; password: string }>;
    if (!email || !password) {
      res.status(400).json({ error: "Email and password are required" });
      return;
    }

    try {
      const result = await signIn(email, password);
      if (!result) {
        res.status(401).json({ error: "Invalid email or password" });
        return;
      }

      res.cookie(SESSION_COOKIE_NAME, result.token, {
        httpOnly: true,
        sameSite: "lax",
        maxAge: 12 * 60 * 60 * 1000,
      });
      res.json({ kind: result.payload.kind });
    } catch (error) {
      // A database hiccup must not take the whole API down: log the real error, tell the
      // person to try again.
      console.error("[auth] sign-in failed:", error);
      if (!res.headersSent) {
        res.status(503).json({ error: "Temporary problem, please try again." });
      }
    }
  });

  app.post("/auth/sign-out", (_req, res) => {
    res.clearCookie(SESSION_COOKIE_NAME);
    res.status(204).end();
  });

  app.get("/platform-admin/tenants", requirePlatformAdmin, async (req, res) => {
    const search = typeof req.query.search === "string" ? req.query.search : undefined;
    try {
      const tenants = await listTenants(search);
      res.json({ tenants });
    } catch (error) {
      console.error("[platform-admin] listing tenants failed:", error);
      res.status(503).json({ error: "Temporary problem, please try again." });
    }
  });

  app.post("/platform-admin/tenants", requirePlatformAdmin, async (req, res) => {
    const body = req.body as Partial<ProvisionTenantInput>;
    const missing = REQUIRED_FIELDS.filter((field) => !body[field]);
    if (missing.length > 0) {
      res.status(400).json({
        error: `Fill in: ${missing.map((field) => REQUIRED_FIELD_LABELS[field]).join(", ")}.`,
      });
      return;
    }

    try {
      const result = await provisionTenant(body as ProvisionTenantInput);
      res.status(201).json(result);
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : "Something went wrong. Please try again.",
      });
    }
  });

  app.post("/platform-admin/tenants/:id/reset-password", requirePlatformAdmin, async (req, res) => {
    const id = req.params.id as string;
    const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
    if (!newPassword) {
      res.status(400).json({ error: "Enter the new password." });
      return;
    }

    try {
      const result = await resetTenantOwnerPassword(id, newPassword);
      res.status(200).json(result);
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : "Something went wrong. Please try again.",
      });
    }
  });

  app.post("/platform-admin/tenants/:id/owner-email", requirePlatformAdmin, async (req, res) => {
    const id = req.params.id as string;
    const newEmail = typeof req.body?.newEmail === "string" ? req.body.newEmail.trim() : "";
    if (!newEmail) {
      res.status(400).json({ error: "Enter the new email." });
      return;
    }

    try {
      const result = await updateTenantOwnerEmail(id, newEmail);
      res.status(200).json(result);
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : "Something went wrong. Please try again.",
      });
    }
  });

  app.get("/roles", requireTenantUser, async (req, res) => {
    const result = await listRoles.execute(getActor(req), undefined);
    sendCapabilityResult(res, result);
  });

  app.post("/roles", requireTenantUser, async (req, res) => {
    const result = await createRole.execute(getActor(req), req.body);
    sendCapabilityResult(res, result, 201);
  });

  app.put("/roles/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await updateRole.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.delete("/roles/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await deleteRole.execute(getActor(req), { id });
    sendCapabilityResult(res, result);
  });

  app.get("/me", requireTenantUser, async (req, res) => {
    try {
      const me = await getCurrentUser(getActor(req));
      res.json(me);
    } catch (error) {
      console.error("[me] loading the signed-in user failed:", error);
      if (!res.headersSent) {
        res.status(503).json({ error: "Temporary problem, please try again." });
      }
    }
  });

  app.get("/stores", requireTenantUser, async (req, res) => {
    try {
      // The switcher and till see only stores that are on; Settings asks for all of them.
      const stores = await listMyStores(getActor(req), {
        includeInactive: req.query.include === "all",
      });
      res.json({ stores });
    } catch (error) {
      console.error("[stores] loading the shop list failed:", error);
      if (!res.headersSent) {
        res.status(503).json({ error: "Temporary problem, please try again." });
      }
    }
  });

  app.get("/store-types", requireTenantUser, async (req, res) => {
    try {
      res.json({ types: await listStoreTypes(getActor(req)) });
    } catch (error) {
      console.error("[store-types] loading the store types failed:", error);
      if (!res.headersSent) {
        res.status(503).json({ error: "Temporary problem, please try again." });
      }
    }
  });

  app.post("/stores", requireTenantUser, async (req, res) => {
    const result = await createStore.execute(getActor(req), req.body);
    sendCapabilityResult(res, result, 201);
  });

  app.put("/stores/:id", requireTenantUser, async (req, res) => {
    const storeId = req.params.id as string;
    const result = await updateStore.execute(getActor(req), { ...req.body, storeId });
    sendCapabilityResult(res, result);
  });

  app.put("/stores/:id/gst", requireTenantUser, async (req, res) => {
    const storeId = req.params.id as string;
    const result = await setStoreGst.execute(getActor(req), { ...req.body, storeId });
    sendCapabilityResult(res, result);
  });

  app.put("/stores/:id/kitchen", requireTenantUser, async (req, res) => {
    const storeId = req.params.id as string;
    const result = await setStoreKitchen.execute(getActor(req), { ...req.body, storeId });
    sendCapabilityResult(res, result);
  });

  app.put("/stores/:id/status", requireTenantUser, async (req, res) => {
    const storeId = req.params.id as string;
    const result = await setStoreStatus.execute(getActor(req), { ...req.body, storeId });
    sendCapabilityResult(res, result);
  });

  app.get("/till-pin", requireTenantUser, async (req, res) => {
    const result = await getTillPinStatus.execute(getActor(req), undefined);
    sendCapabilityResult(res, result);
  });

  app.put("/till-pin", requireTenantUser, async (req, res) => {
    const result = await setTillPin.execute(getActor(req), req.body);
    sendCapabilityResult(res, result);
  });

  app.get("/pos-devices", requireTenantUser, async (req, res) => {
    const storeId = typeof req.query.storeId === "string" ? req.query.storeId : undefined;
    const includeRevoked = req.query.includeRevoked === "true";
    const result = await listPosDevices.execute(getActor(req), { storeId, includeRevoked });
    sendCapabilityResult(res, result);
  });

  app.post("/pos-devices/:id/revoke", requireTenantUser, async (req, res) => {
    const deviceId = req.params.id as string;
    const result = await revokePosDevice.execute(getActor(req), { deviceId });
    sendCapabilityResult(res, result);
  });

  app.post("/pos-devices/:id/re-pair", requireTenantUser, async (req, res) => {
    const deviceId = req.params.id as string;
    const result = await rePairPosDevice.execute(getActor(req), { deviceId });
    sendCapabilityResult(res, result);
  });

  app.put("/pos-devices/:id", requireTenantUser, async (req, res) => {
    const deviceId = req.params.id as string;
    const result = await renamePosDevice.execute(getActor(req), { ...req.body, deviceId });
    sendCapabilityResult(res, result);
  });

  app.post("/pos-devices/:id/code", requireTenantUser, async (req, res) => {
    const deviceId = req.params.id as string;
    const result = await regeneratePairingCode.execute(getActor(req), { deviceId });
    sendCapabilityResult(res, result);
  });

  app.post("/pos-devices", requireTenantUser, async (req, res) => {
    const result = await createPosDevice.execute(getActor(req), req.body);
    sendCapabilityResult(res, result, 201);
  });

  app.get("/categories", requireTenantUser, async (req, res) => {
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    const result = await listCategories.execute(getActor(req), { storeId });
    sendCapabilityResult(res, result);
  });

  app.post("/categories", requireTenantUser, async (req, res) => {
    const result = await createCategory.execute(getActor(req), req.body);
    sendCapabilityResult(res, result, 201);
  });

  app.put("/categories/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await renameCategory.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.delete("/categories/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await deleteCategory.execute(getActor(req), { id });
    sendCapabilityResult(res, result);
  });

  app.get("/products", requireTenantUser, async (req, res) => {
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    const result = await listProducts.execute(getActor(req), { storeId });
    sendCapabilityResult(res, result);
  });

  app.post("/products", requireTenantUser, async (req, res) => {
    const result = await createProduct.execute(getActor(req), req.body);
    sendCapabilityResult(res, result, 201);
  });

  app.put("/products/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await updateProduct.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.put("/products/:id/status", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await setProductStatus.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.put("/products/:id/unit", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await setProductUnit.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.post("/products/:id/variants", requireTenantUser, async (req, res) => {
    const sellableId = req.params.id as string;
    const result = await createVariant.execute(getActor(req), { ...req.body, sellableId });
    sendCapabilityResult(res, result, 201);
  });

  app.put("/variants/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await updateVariant.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.put("/variants/:id/status", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await setVariantStatus.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.get("/catalogue", requireTenantUser, async (req, res) => {
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    const result = await listCatalogue.execute(getActor(req), { storeId });
    sendCapabilityResult(res, result);
  });

  app.get("/till/items", requireTenantUser, async (req, res) => {
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    const result = await listTillItems.execute(getActor(req), { storeId });
    sendCapabilityResult(res, result);
  });

  app.get("/catalogue/candidates", requireTenantUser, async (req, res) => {
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    const result = await listCatalogueCandidates.execute(getActor(req), { storeId });
    sendCapabilityResult(res, result);
  });

  app.get("/catalogue/settings", requireTenantUser, async (req, res) => {
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    const result = await getCatalogueSettings.execute(getActor(req), { storeId });
    sendCapabilityResult(res, result);
  });

  app.put("/catalogue/settings", requireTenantUser, async (req, res) => {
    const result = await setCatalogueAutoImport.execute(getActor(req), req.body);
    sendCapabilityResult(res, result);
  });

  app.post("/catalogue/import", requireTenantUser, async (req, res) => {
    const result = await addToCatalogue.execute(getActor(req), req.body);
    sendCapabilityResult(res, result);
  });

  app.delete("/catalogue/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    const result = await removeFromCatalogue.execute(getActor(req), { id, storeId });
    sendCapabilityResult(res, result);
  });

  app.post("/catalogue/items", requireTenantUser, async (req, res) => {
    const result = await createMadeToOrderItem.execute(getActor(req), req.body);
    sendCapabilityResult(res, result, 201);
  });

  app.put("/catalogue/items/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await updateMadeToOrderItem.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.put("/catalogue/items/:id/enabled", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await setCatalogueItemEnabled.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.delete("/catalogue/items/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    const result = await deleteMadeToOrderItem.execute(getActor(req), { id, storeId });
    sendCapabilityResult(res, result);
  });

  app.get("/customers", requireTenantUser, async (req, res) => {
    const includeArchived = req.query.includeArchived === "true";
    const result = await listCustomers.execute(getActor(req), { includeArchived });
    sendCapabilityResult(res, result);
  });

  // Before "/customers/:id", or "payments" would be read as a customer id.
  app.get("/customers/payment-options", requireTenantUser, async (req, res) => {
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    const result = await listCustomerPaymentOptions.execute(getActor(req), { storeId });
    sendCapabilityResult(res, result);
  });

  app.get("/customers/sales", requireTenantUser, async (req, res) => {
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    // One page of one customer's purchase history.
    const result = await listCustomerSales.execute(getActor(req), {
      storeId,
      customerId: (req.query.customerId as string | undefined) ?? "",
      page: req.query.page === undefined ? undefined : Number(req.query.page),
      pageSize: req.query.pageSize === undefined ? undefined : Number(req.query.pageSize),
    });
    sendCapabilityResult(res, result);
  });

  app.get("/customers/sales/insights", requireTenantUser, async (req, res) => {
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    const result = await getCustomerSalesInsights.execute(getActor(req), {
      storeId,
      customerId: (req.query.customerId as string | undefined) ?? "",
    });
    sendCapabilityResult(res, result);
  });

  app.get("/customers/payments", requireTenantUser, async (req, res) => {
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    const customerId = typeof req.query.customerId === "string" ? req.query.customerId : undefined;
    const result = await listCustomerPayments.execute(getActor(req), { storeId, customerId });
    sendCapabilityResult(res, result);
  });

  app.post("/customers/:id/payments", requireTenantUser, async (req, res) => {
    const customerId = req.params.id as string;
    const result = await receiveCustomerPayment.execute(getActor(req), { ...req.body, customerId });
    sendCapabilityResult(res, result, 201);
  });

  app.get("/customers/:id/statement", requireTenantUser, async (req, res) => {
    const text = (value: unknown) =>
      typeof value === "string" && value !== "" ? value : undefined;
    // One page of the statement for a range of days, with that range's balances and totals.
    const result = await listCustomerStatement.execute(getActor(req), {
      customerId: req.params.id as string,
      from: text(req.query.from),
      to: text(req.query.to),
      timeZone: text(req.query.timeZone),
      page: req.query.page === undefined ? undefined : Number(req.query.page),
      pageSize: req.query.pageSize === undefined ? undefined : Number(req.query.pageSize),
    });
    sendCapabilityResult(res, result);
  });

  app.get("/customers/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await getCustomer.execute(getActor(req), { id });
    sendCapabilityResult(res, result);
  });

  app.post("/customers", requireTenantUser, async (req, res) => {
    const result = await createCustomer.execute(getActor(req), req.body);
    sendCapabilityResult(res, result, 201);
  });

  app.put("/customers/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await updateCustomer.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.put("/customers/:id/status", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await setCustomerStatus.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.post("/till/preview", requireTenantUser, async (req, res) => {
    const result = await previewSale.execute(getActor(req), req.body);
    sendCapabilityResult(res, result);
  });

  app.get("/till/payment-options", requireTenantUser, async (req, res) => {
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    const result = await listTillPaymentOptions.execute(getActor(req), { storeId });
    sendCapabilityResult(res, result);
  });

  app.get("/sales", requireTenantUser, async (req, res) => {
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    // One page of the store's sales; the totals over all of them come from /sales/summary.
    const result = await listSales.execute(getActor(req), {
      ...salesFilterFrom(req.query, storeId),
      page: req.query.page === undefined ? undefined : Number(req.query.page),
      pageSize: req.query.pageSize === undefined ? undefined : Number(req.query.pageSize),
    });
    sendCapabilityResult(res, result);
  });

  app.post("/sales/:id/returns", requireTenantUser, async (req, res) => {
    const saleId = req.params.id as string;
    const result = await createSaleReturn.execute(getActor(req), { ...req.body, saleId });
    sendCapabilityResult(res, result, 201);
  });

  app.post("/sales/:id/void", requireTenantUser, async (req, res) => {
    const saleId = req.params.id as string;
    const result = await voidSale.execute(getActor(req), { ...req.body, saleId });
    sendCapabilityResult(res, result);
  });

  // Till sales that need attention (docs/pos-step-e-logic.md). Before "/sales/:id", or
  // "attention" would be read as a sale id.
  const storeOf = (req: Request, res: Response): string | null => {
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return null;
    }
    return storeId;
  };
  app.get("/sales/summary", requireTenantUser, async (req, res) => {
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    const result = await getSalesSummary.execute(
      getActor(req),
      salesFilterFrom(req.query, storeId),
    );
    sendCapabilityResult(res, result);
  });

  app.get("/sales/attention", requireTenantUser, async (req, res) => {
    const storeId = storeOf(req, res);
    if (!storeId) return;
    sendCapabilityResult(res, await listSaleAttention.execute(getActor(req), { storeId }));
  });
  app.get("/sales/attention/count", requireTenantUser, async (req, res) => {
    const storeId = storeOf(req, res);
    if (!storeId) return;
    sendCapabilityResult(res, await countSaleAttention.execute(getActor(req), { storeId }));
  });
  app.post("/sales/flags/:id/check", requireTenantUser, async (req, res) => {
    const storeId = storeOf(req, res);
    if (!storeId) return;
    const body = (req.body ?? {}) as { note?: string };
    const result = await checkSaleFlag.execute(getActor(req), {
      storeId,
      flagId: req.params.id as string,
      note: body.note,
    });
    sendCapabilityResult(res, result);
  });
  app.get("/held-sales/choices", requireTenantUser, async (req, res) => {
    const storeId = storeOf(req, res);
    if (!storeId) return;
    sendCapabilityResult(res, await listHeldSaleChoices.execute(getActor(req), { storeId }));
  });
  app.post("/held-sales/:id/retry", requireTenantUser, async (req, res) => {
    const storeId = storeOf(req, res);
    if (!storeId) return;
    const body = (req.body ?? {}) as { items?: unknown; methods?: unknown };
    const result = await retryHeldSale.execute(getActor(req), {
      storeId,
      id: req.params.id as string,
      items: body.items as never,
      methods: body.methods as never,
    });
    sendCapabilityResult(res, result);
  });
  app.post("/held-sales/:id/settle", requireTenantUser, async (req, res) => {
    const storeId = storeOf(req, res);
    if (!storeId) return;
    const body = (req.body ?? {}) as { note?: string };
    const result = await settleHeldSale.execute(getActor(req), {
      storeId,
      id: req.params.id as string,
      note: body.note ?? "",
    });
    sendCapabilityResult(res, result);
  });

  // Before "/sales/:id", or "payment-options" would be read as a sale id.
  app.get("/sales/payment-options", requireTenantUser, async (req, res) => {
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    const result = await listSaleRefundOptions.execute(getActor(req), { storeId });
    sendCapabilityResult(res, result);
  });

  app.get("/sales/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    const result = await getSale.execute(getActor(req), { storeId, id });
    sendCapabilityResult(res, result);
  });

  app.post("/sales", requireTenantUser, async (req, res) => {
    const result = await createSale.execute(getActor(req), req.body);
    sendCapabilityResult(res, result, 201);
  });

  app.get("/till/customers", requireTenantUser, async (req, res) => {
    const result = await listTillCustomers.execute(getActor(req), undefined);
    sendCapabilityResult(res, result);
  });

  app.post("/till/customers", requireTenantUser, async (req, res) => {
    const result = await quickAddCustomer.execute(getActor(req), req.body);
    sendCapabilityResult(res, result, 201);
  });

  // Lookups: small pickers under the asking screen's own area - see capabilities/reads/lookups.ts.
  const requireStoreId = (req: Request, res: Response): string | null => {
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return null;
    }
    return storeId;
  };

  app.get("/lookups/suppliers", requireTenantUser, async (req, res) => {
    const result = await lookupSuppliers.execute(getActor(req), undefined);
    sendCapabilityResult(res, result);
  });

  app.get("/lookups/accounts", requireTenantUser, async (req, res) => {
    const storeId = requireStoreId(req, res);
    if (!storeId) return;
    const result = await lookupAccounts.execute(getActor(req), { storeId });
    sendCapabilityResult(res, result);
  });

  app.get("/lookups/payment-methods", requireTenantUser, async (req, res) => {
    const result = await lookupPaymentMethods.execute(getActor(req), undefined);
    sendCapabilityResult(res, result);
  });

  app.get("/lookups/units", requireTenantUser, async (req, res) => {
    const result = await lookupUnits.execute(getActor(req), undefined);
    sendCapabilityResult(res, result);
  });

  app.get("/lookups/categories", requireTenantUser, async (req, res) => {
    const storeId = requireStoreId(req, res);
    if (!storeId) return;
    const result = await lookupCategories.execute(getActor(req), { storeId });
    sendCapabilityResult(res, result);
  });

  app.get("/lookups/customers", requireTenantUser, async (req, res) => {
    const result = await lookupCustomers.execute(getActor(req), undefined);
    sendCapabilityResult(res, result);
  });

  app.get("/lookups/purchase-products", requireTenantUser, async (req, res) => {
    const storeId = requireStoreId(req, res);
    if (!storeId) return;
    const result = await lookupPurchasableProducts.execute(getActor(req), { storeId });
    sendCapabilityResult(res, result);
  });

  app.post("/purchase-products/:id/variants", requireTenantUser, async (req, res) => {
    const sellableId = req.params.id as string;
    const result = await createPurchaseVariant.execute(getActor(req), {
      name: req.body.name,
      sku: req.body.sku,
      basePrice: req.body.basePrice,
      gstRate: req.body.gstRate,
      gstIncluded: req.body.gstIncluded,
      sellableId,
    });
    sendCapabilityResult(res, result, 201);
  });

  app.get("/dashboard", requireTenantUser, async (req, res) => {
    const { storeId, from, to, timeZone } = req.query as Record<string, string | undefined>;
    if (!storeId || !from || !to) {
      res.status(400).json({ error: "Choose a shop and a date range." });
      return;
    }
    const result = await getDashboard.execute(getActor(req), { storeId, from, to, timeZone });
    sendCapabilityResult(res, result);
  });

  app.get("/gst-report", requireTenantUser, async (req, res) => {
    const { storeId, month, timeZone } = req.query as Record<string, string | undefined>;
    if (!storeId || !month) {
      res.status(400).json({ error: "Choose a shop and a month." });
      return;
    }
    const result = await getGstReport.execute(getActor(req), { storeId, month, timeZone });
    sendCapabilityResult(res, result);
  });

  app.get("/users", requireTenantUser, async (req, res) => {
    const result = await listUsers.execute(getActor(req), undefined);
    sendCapabilityResult(res, result);
  });

  app.post("/users", requireTenantUser, async (req, res) => {
    const result = await createUser.execute(getActor(req), req.body);
    sendCapabilityResult(res, result, 201);
  });

  app.put("/users/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await updateUser.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.put("/users/:id/status", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await setUserStatus.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.post("/users/:id/reset-password", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await resetUserPassword.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.get("/suppliers", requireTenantUser, async (req, res) => {
    const result = await listSuppliers.execute(getActor(req), undefined);
    sendCapabilityResult(res, result);
  });

  app.get("/suppliers/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await getSupplier.execute(getActor(req), { id });
    sendCapabilityResult(res, result);
  });

  app.post("/suppliers", requireTenantUser, async (req, res) => {
    const result = await createSupplier.execute(getActor(req), req.body);
    sendCapabilityResult(res, result, 201);
  });

  app.put("/suppliers/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await updateSupplier.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.put("/suppliers/:id/status", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await setSupplierStatus.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.get("/accounts", requireTenantUser, async (req, res) => {
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    const result = await listAccounts.execute(getActor(req), { storeId });
    sendCapabilityResult(res, result);
  });

  app.post("/accounts", requireTenantUser, async (req, res) => {
    const result = await createAccount.execute(getActor(req), req.body);
    sendCapabilityResult(res, result, 201);
  });

  app.put("/accounts/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await updateAccount.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.put("/accounts/:id/status", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await setAccountStatus.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.get("/account-transfers", requireTenantUser, async (req, res) => {
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    const result = await listTransfers.execute(getActor(req), { storeId });
    sendCapabilityResult(res, result);
  });

  app.get("/account-ledger", requireTenantUser, async (req, res) => {
    const storeId = requireStoreId(req, res);
    if (!storeId) return;
    const text = (key: string) => {
      const value = req.query[key];
      return typeof value === "string" && value !== "" ? value : undefined;
    };
    const result = await listAccountLedger.execute(getActor(req), {
      storeId,
      accountId: text("accountId"),
      direction: text("direction") as "in" | "out" | undefined,
      kind: text("kind"),
      from: text("from"),
      to: text("to"),
      page: Number(text("page") ?? 1),
      pageSize: Number(text("pageSize") ?? 25),
    });
    sendCapabilityResult(res, result);
  });

  app.post("/account-deposits", requireTenantUser, async (req, res) => {
    const result = await addMoneyIn.execute(getActor(req), req.body);
    sendCapabilityResult(res, result);
  });

  app.post("/account-transfers", requireTenantUser, async (req, res) => {
    const result = await createTransfer.execute(getActor(req), req.body);
    sendCapabilityResult(res, result, 201);
  });

  app.get("/payment-methods", requireTenantUser, async (req, res) => {
    const storeId = typeof req.query.storeId === "string" ? req.query.storeId : undefined;
    const result = await listPaymentMethods.execute(getActor(req), { storeId });
    sendCapabilityResult(res, result);
  });

  app.post("/payment-methods", requireTenantUser, async (req, res) => {
    const result = await createPaymentMethod.execute(getActor(req), req.body);
    sendCapabilityResult(res, result, 201);
  });

  app.put("/payment-methods/order", requireTenantUser, async (req, res) => {
    const result = await reorderPaymentMethods.execute(getActor(req), req.body);
    sendCapabilityResult(res, result);
  });

  app.delete("/payment-methods/order", requireTenantUser, async (req, res) => {
    const result = await resetPaymentMethodOrder.execute(getActor(req), undefined);
    sendCapabilityResult(res, result);
  });

  app.put("/payment-methods/:id/account", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await setPaymentMethodAccount.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.put("/payment-methods/:id/status", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await setPaymentMethodStatus.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.put("/payment-methods/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await renamePaymentMethod.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.get("/units", requireTenantUser, async (req, res) => {
    const result = await listUnits.execute(getActor(req), undefined);
    sendCapabilityResult(res, result);
  });

  app.post("/units", requireTenantUser, async (req, res) => {
    const result = await createUnit.execute(getActor(req), req.body);
    sendCapabilityResult(res, result, 201);
  });

  // "/units/order" has to come before "/units/:id", or "order" would be read as a unit id.
  app.put("/units/order", requireTenantUser, async (req, res) => {
    const result = await reorderUnits.execute(getActor(req), req.body);
    sendCapabilityResult(res, result);
  });

  app.delete("/units/order", requireTenantUser, async (req, res) => {
    const result = await resetUnitOrder.execute(getActor(req), undefined);
    sendCapabilityResult(res, result);
  });

  app.put("/units/:id/status", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await setUnitStatus.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.put("/units/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await updateUnit.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.delete("/units/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await deleteUnit.execute(getActor(req), { id });
    sendCapabilityResult(res, result);
  });

  app.get("/expense-categories", requireTenantUser, async (req, res) => {
    const result = await listExpenseCategories.execute(getActor(req), undefined);
    sendCapabilityResult(res, result);
  });

  app.post("/expense-categories", requireTenantUser, async (req, res) => {
    const result = await createExpenseCategory.execute(getActor(req), req.body);
    sendCapabilityResult(res, result, 201);
  });

  app.put("/expense-categories/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await renameExpenseCategory.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.delete("/expense-categories/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await deleteExpenseCategory.execute(getActor(req), { id });
    sendCapabilityResult(res, result);
  });

  app.get("/expenses", requireTenantUser, async (req, res) => {
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    const result = await listExpenses.execute(getActor(req), {
      ...expenseFilterFrom(req.query, storeId),
      page: req.query.page === undefined ? undefined : Number(req.query.page),
      pageSize: req.query.pageSize === undefined ? undefined : Number(req.query.pageSize),
    });
    sendCapabilityResult(res, result);
  });

  app.get("/expenses/summary", requireTenantUser, async (req, res) => {
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    const result = await getExpensesSummary.execute(
      getActor(req),
      expenseFilterFrom(req.query, storeId),
    );
    sendCapabilityResult(res, result);
  });

  app.post("/expenses", requireTenantUser, async (req, res) => {
    const result = await createExpense.execute(getActor(req), req.body);
    sendCapabilityResult(res, result, 201);
  });

  app.put("/expenses/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await updateExpense.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.put("/expenses/:id/pay", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await payExpense.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.delete("/expenses/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await deleteExpense.execute(getActor(req), { id });
    sendCapabilityResult(res, result);
  });

  app.get("/purchases", requireTenantUser, async (req, res) => {
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    const text = (value: unknown) =>
      typeof value === "string" && value !== "" ? value : undefined;
    const result = await listPurchases.execute(getActor(req), {
      storeId,
      q: text(req.query.q),
      supplierId: text(req.query.supplierId),
      variantId: text(req.query.variantId),
      boughtOnly: req.query.boughtOnly === "true",
      page: req.query.page === undefined ? undefined : Number(req.query.page),
      pageSize: req.query.pageSize === undefined ? undefined : Number(req.query.pageSize),
    });
    sendCapabilityResult(res, result);
  });

  app.post("/purchases", requireTenantUser, async (req, res) => {
    const result = await createPurchase.execute(getActor(req), req.body);
    sendCapabilityResult(res, result, 201);
  });

  app.post("/purchases/received", requireTenantUser, async (req, res) => {
    const result = await recordReceivedPurchase.execute(getActor(req), req.body);
    sendCapabilityResult(res, result, 201);
  });

  app.put("/purchases/:id", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await updatePurchase.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.put("/purchases/:id/status", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await setPurchaseStatus.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.post("/purchases/:id/receive", requireTenantUser, async (req, res) => {
    const id = req.params.id as string;
    const result = await receivePurchase.execute(getActor(req), { ...req.body, id });
    sendCapabilityResult(res, result);
  });

  app.get("/purchases/summary", requireTenantUser, async (req, res) => {
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    const text = (value: unknown) =>
      typeof value === "string" && value !== "" ? value : undefined;
    const result = await getPurchasesSummary.execute(getActor(req), {
      storeId,
      supplierId: text(req.query.supplierId),
      variantId: text(req.query.variantId),
    });
    sendCapabilityResult(res, result);
  });

  app.get("/purchases/:id", requireTenantUser, async (req, res) => {
    const result = await getPurchase.execute(getActor(req), { id: req.params.id as string });
    sendCapabilityResult(res, result);
  });

  app.get("/purchases/:id/payments", requireTenantUser, async (req, res) => {
    const purchaseId = req.params.id as string;
    const result = await listPurchasePayments.execute(getActor(req), { purchaseId });
    sendCapabilityResult(res, result);
  });

  app.post("/purchases/:id/payments", requireTenantUser, async (req, res) => {
    const purchaseId = req.params.id as string;
    const result = await createPurchasePayment.execute(getActor(req), { ...req.body, purchaseId });
    sendCapabilityResult(res, result, 201);
  });

  // docs/stock-chunks.md, chunk 5: the stock list, one page at a time.
  app.get("/stock/list", requireTenantUser, async (req, res) => {
    const storeId = req.query.storeId as string | undefined;
    if (!storeId) {
      res.status(400).json({ error: "Choose a shop first." });
      return;
    }
    const result = await listStockPage.execute(getActor(req), {
      storeId,
      q: typeof req.query.q === "string" ? req.query.q : undefined,
      page: req.query.page === undefined ? undefined : Number(req.query.page),
      pageSize: req.query.pageSize === undefined ? undefined : Number(req.query.pageSize),
    });
    sendCapabilityResult(res, result);
  });

  app.get("/stock/products/:id", requireTenantUser, async (req, res) => {
    const result = await getProductStock.execute(getActor(req), {
      productId: req.params.id as string,
    });
    sendCapabilityResult(res, result);
  });

  app.get("/variants/:id/batches", requireTenantUser, async (req, res) => {
    const variantId = req.params.id as string;
    const result = await listInventoryBatches.execute(getActor(req), { variantId });
    sendCapabilityResult(res, result);
  });

  app.get("/variants/:id/stock", requireTenantUser, async (req, res) => {
    const result = await getVariantStockSummary.execute(getActor(req), {
      variantId: req.params.id as string,
    });
    sendCapabilityResult(res, result);
  });

  app.get("/variants/:id/owed", requireTenantUser, async (req, res) => {
    const result = await getVariantOwed.execute(getActor(req), {
      variantId: req.params.id as string,
    });
    sendCapabilityResult(res, result);
  });

  // docs/stock-chunks.md, chunk 8: one page of movements, with totals over the whole history.
  app.get("/variants/:id/movements/page", requireTenantUser, async (req, res) => {
    const q = req.query;
    const result = await listStockMovementsPage.execute(getActor(req), {
      variantId: req.params.id as string,
      kind: typeof q.kind === "string" && q.kind ? (q.kind as never) : undefined,
      page: q.page === undefined ? undefined : Number(q.page),
      pageSize: q.pageSize === undefined ? undefined : Number(q.pageSize),
    });
    sendCapabilityResult(res, result);
  });

  app.post("/variants/:id/movements", requireTenantUser, async (req, res) => {
    const variantId = req.params.id as string;
    const result = await recordStockMovement.execute(getActor(req), { ...req.body, variantId });
    sendCapabilityResult(res, result, 201);
  });

  // Last stop for anything a route or its middleware let escape (a database failure, say). Must
  // be registered after every route. Logs the real error and answers "try again" so one bad
  // moment cannot stop the whole API.
  const handleUnexpectedError: ErrorRequestHandler = (error, req, res, next) => {
    console.error(`[api] ${req.method} ${req.path} failed:`, error);
    if (res.headersSent) {
      next(error);
      return;
    }
    res.status(503).json({ error: "Temporary problem, please try again." });
  };
  app.use(handleUnexpectedError);

  return app;
}
