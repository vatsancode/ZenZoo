import { Prisma } from "@prisma/client";
import { quantityIssue, toPaise, toRupees, type PricedCart } from "@zenzoo/pricing";
import { runInTenantContext, type TenantTx } from "../../shared/tenantContext";
import { toQuantity } from "../../shared/quantity";
import { money } from "./pricing";
import { lockItems, takeStock } from "./stock";
import { checkArithmetic, TILL_SALE_VERSION, tillSaleSchema, type TillSale } from "./tillSaleInput";

/**
 * Takes one sale a till has already made (docs/pos-step-b-logic.md). The customer has paid and
 * left, so a true sale is never refused for being out of date: it is saved at the till's own prices
 * and anything odd is flagged. One that can't be stored as a sale is held whole for the team. Only
 * a sale that can't be trusted is rejected.
 *
 * The paired till is what is trusted here (not a signed-in session, which may have run out long
 * ago), so there is no permission check: the sale already happened. It is recorded against the
 * cashier it names.
 */

/** The paired till sending the upload. */
export interface UploadingTill {
  deviceId: string;
  tenantId: string;
  storeId: string;
}

export type TillSaleResult =
  | { id: string; result: "saved" | "already_saved"; saleNumber: string; flags: string[] }
  | { id: string | null; result: "held" | "rejected" | "retry"; reason: string };

/** A long bill is saved one row at a time: far more than the usual 5 seconds is allowed. */
const SAVE_TIMEOUT_MS = 30_000;
const FUTURE_ALLOWED_MS = 60 * 60 * 1000;
const OLD_AFTER_MS = 30 * 24 * 60 * 60 * 1000;
const RECEIPT_NUMBER = /^T([1-9]\d{0,5})-\d{6,9}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TRY_LATER = "Temporary problem, send this sale again later.";

type FlagKind =
  | "price_changed"
  | "stock_short"
  | "item_unavailable"
  | "method_off"
  | "customer_archived"
  | "customer_missing"
  | "cashier_inactive"
  | "cashier_missing"
  | "clock_wrong"
  | "duplicate_number"
  | "old_sale"
  | "quantity_unit";

/** One flag of each kind per sale, listing everything it applies to. */
class Flags {
  private readonly byKind = new Map<FlagKind, Prisma.InputJsonObject[]>();
  add(kind: FlagKind, detail: Prisma.InputJsonObject = {}) {
    this.byKind.set(kind, [...(this.byKind.get(kind) ?? []), detail]);
  }
  entries() {
    return [...this.byKind.entries()];
  }
}

/** The id is taken by a sale this till can't see, so this one can never be saved under it. */
class SaleIdTaken extends Error {}

const rejected = (id: string | null, reason: string): TillSaleResult => ({
  id,
  result: "rejected",
  reason,
});

/** The answer for a sale id the server has seen before, or null for a new one. */
async function seenBefore(
  tx: TenantTx,
  till: UploadingTill,
  id: string,
  receiptNumber: unknown,
  total: unknown,
  options: RecordOptions = {},
): Promise<TillSaleResult | null> {
  const sale = await tx.sales.findFirst({
    where: { id, tenant_id: till.tenantId },
    select: {
      store_id: true,
      sale_number: true,
      printed_receipt_number: true,
      total_amount: true,
      sale_flags: { select: { kind: true }, orderBy: { kind: "asc" } },
    },
  });
  if (sale) {
    const same =
      sale.store_id === till.storeId &&
      sale.printed_receipt_number === receiptNumber &&
      toPaise(sale.total_amount.toString()) === total;
    if (!same) return rejected(id, "A different sale is already saved under this id.");
    return {
      id,
      result: "already_saved",
      saleNumber: sale.sale_number ?? "",
      flags: sale.sale_flags.map((flag) => flag.kind),
    };
  }
  if (options.retryingHeld) return null;
  const held = await tx.held_sales.findFirst({
    where: { id, tenant_id: till.tenantId },
    select: { reason: true },
  });
  return held ? { id, result: "held", reason: held.reason } : null;
}

/** The number this sale is saved under: the printed one, or with -D1, -D2... if that is taken. */
async function freeNumber(tx: TenantTx, till: UploadingTill, printed: string): Promise<string> {
  // Two sales printed alike, arriving at once, take turns.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`receipt:${till.storeId}:${printed}`}, 0))`;
  for (let copy = 0; ; copy += 1) {
    const candidate = copy === 0 ? printed : `${printed}-D${copy}`;
    const taken = await tx.sales.findFirst({
      where: { tenant_id: till.tenantId, store_id: till.storeId, sale_number: candidate },
      select: { id: true },
    });
    if (!taken) return candidate;
  }
}

async function hold(
  tx: TenantTx,
  till: UploadingTill,
  sale: TillSale,
  reason: string,
): Promise<TillSaleResult> {
  // Held again on a retry: the reason is brought up to date, the sale kept as the till sent it.
  await tx.held_sales.upsert({
    where: { tenant_id_id: { tenant_id: till.tenantId, id: sale.id } },
    update: { reason },
    create: {
      tenant_id: till.tenantId,
      id: sale.id,
      store_id: till.storeId,
      pos_device_id: sale.deviceId,
      reason,
      payload: sale as unknown as Prisma.InputJsonValue,
    },
  });
  return { id: sale.id, result: "held", reason };
}

async function save(
  tx: TenantTx,
  till: UploadingTill,
  sale: TillSale,
  cart: PricedCart,
  now: Date,
): Promise<TillSaleResult> {
  const flags = new Flags();
  const tenantId = till.tenantId;

  // Belongs here. An old record of this store's till is fine: sales survive pairing again.
  if (sale.storeId !== till.storeId) return rejected(sale.id, "This sale belongs to another store.");
  const device = await tx.pos_devices.findFirst({
    where: { id: sale.deviceId, tenant_id: tenantId, store_id: till.storeId },
    select: { id: true },
  });
  if (!device) return rejected(sale.id, "This sale wasn't made on a till of this store.");

  const prefix = RECEIPT_NUMBER.exec(sale.receiptNumber);
  const counter = await tx.receipt_counters.findFirst({
    where: { tenant_id: tenantId, store_id: till.storeId, prefix: "TILL" },
    select: { last_number: true },
  });
  if (!prefix || Number(prefix[1]) > (counter?.last_number ?? 0)) {
    return rejected(sale.id, "The receipt number isn't one this store's tills use.");
  }

  const methodIds = [...new Set(sale.payments.map((payment) => payment.methodId))];
  const methods = await tx.payment_methods.findMany({
    where: { id: { in: methodIds }, tenant_id: tenantId },
    select: {
      id: true,
      status: true,
      scope: true,
      store_id: true,
      is_customer_credit: true,
      payment_accounts: { select: { id: true, status: true, scope: true, store_id: true } },
    },
  });
  if (methods.some((method) => method.is_customer_credit)) {
    return rejected(sale.id, "A till can't take pay later or store credit yet.");
  }

  // Cashier: recorded against the person named; if they aren't here, against the owner.
  const named = await tx.tenant_memberships.findFirst({
    where: { id: sale.cashier.membershipId, tenant_id: tenantId },
    select: { status: true, user_id: true },
  });
  let userId = named?.user_id ?? null;
  if (userId) {
    if (named!.status !== "active") flags.add("cashier_inactive", { name: sale.cashier.name });
  } else {
    const owner = await tx.tenant_memberships.findFirst({
      where: { tenant_id: tenantId, user_id: { not: null }, roles: { is_owner_role: true } },
      orderBy: [{ status: "asc" }, { created_at: "asc" }],
      select: { user_id: true },
    });
    userId = owner?.user_id ?? null;
    if (!userId) throw new Error("This business has no owner to record the sale under.");
    flags.add("cashier_missing", { ...sale.cashier });
  }
  await tx.$executeRaw`SELECT set_config('app.current_user_id', ${userId}, true)`;
  const actor = { tenantId, userId };

  let customerId: string | null = null;
  if (sale.customer) {
    const customer = await tx.customers.findFirst({
      where: { id: sale.customer.id, tenant_id: tenantId },
      select: { status: true },
    });
    if (!customer) flags.add("customer_missing", { ...sale.customer });
    else {
      customerId = sale.customer.id;
      if (customer.status !== "active") flags.add("customer_archived", { ...sale.customer });
    }
  }

  // Items and methods: without them it can't be a sale, so it is held.
  const variants = await tx.variants.findMany({
    where: {
      id: { in: [...new Set(sale.lines.map((line) => line.variantId))] },
      tenant_id: tenantId,
      store_id: till.storeId,
    },
    select: {
      id: true,
      status: true,
      base_price: true,
      sellables: {
        select: {
          kind: true,
          status: true,
          is_sellable: true,
          catalogue_enabled: true,
          pricing_mode: true,
        },
      },
      units: { select: { code: true, allow_decimals: true } },
    },
  });
  const variantById = new Map(variants.map((variant) => [variant.id, variant]));
  const missingLine = sale.lines.find((line) => !variantById.has(line.variantId));
  if (missingLine) {
    return hold(tx, till, sale, `${missingLine.name} isn't an item of this store.`);
  }

  const usable = (row: { scope: string; store_id: string | null }) =>
    row.scope === "global" || row.store_id === till.storeId;
  const methodById = new Map(methods.map((method) => [method.id, method]));
  for (const payment of sale.payments) {
    const method = methodById.get(payment.methodId);
    if (!method || !usable(method)) {
      return hold(tx, till, sale, `${payment.name} isn't a payment method of this store.`);
    }
    const account = method.payment_accounts;
    if (!account || !usable(account)) {
      return hold(tx, till, sale, `${payment.name} has no account this store can use.`);
    }
    if (method.status !== "active" || account.status !== "active") {
      flags.add("method_off", { methodId: method.id, name: payment.name });
    }
  }

  for (const line of sale.lines) {
    const variant = variantById.get(line.variantId)!;
    const item = variant.sellables;
    const about = { variantId: line.variantId, name: line.name };
    const serverPrice = toPaise(variant.base_price.toString());
    if (item.pricing_mode !== "custom" && serverPrice !== line.unitPrice) {
      flags.add("price_changed", { ...about, tillPrice: line.unitPrice, serverPrice });
    }
    if (
      variant.status !== "active" ||
      item.status !== "active" ||
      !item.is_sellable ||
      !item.catalogue_enabled
    ) {
      flags.add("item_unavailable", about);
    }
    if (quantityIssue(line.quantity, variant.units.allow_decimals)) {
      flags.add("quantity_unit", { ...about, quantity: line.quantity, unit: variant.units.code });
    }
  }

  const tillTime = new Date(sale.soldAt);
  let soldAt = tillTime;
  if (tillTime.getTime() > now.getTime() + FUTURE_ALLOWED_MS) {
    soldAt = now;
    flags.add("clock_wrong", { tillTime: sale.soldAt });
  } else if (tillTime.getTime() < now.getTime() - OLD_AFTER_MS) {
    flags.add("old_sale", { soldAt: sale.soldAt });
  }

  const saleNumber = await freeNumber(tx, till, sale.receiptNumber);
  if (saleNumber !== sale.receiptNumber) {
    flags.add("duplicate_number", { printed: sale.receiptNumber, savedAs: saleNumber });
  }

  // Draft first: the line, batch and payment tables only accept rows for a draft sale.
  const discount = cart.billDiscount > 0 ? sale.billDiscount : null;
  const draft = tx.sales.create({
    data: {
      id: sale.id,
      tenant_id: tenantId,
      store_id: till.storeId,
      customer_id: customerId,
      sold_at: soldAt,
      subtotal_amount: money(cart.subtotal),
      discount_amount: money(cart.billDiscount),
      total_amount: money(cart.total),
      bill_discount_type: discount?.type ?? null,
      bill_discount_value: discount ? discount.value.toFixed(2) : null,
      bill_discount_amount: money(cart.billDiscount),
      source: "pos",
      pos_device_id: device.id,
      received_at: now,
      printed_receipt_number: sale.receiptNumber,
      created_by: userId,
    },
  });
  try {
    await draft;
  } catch (error) {
    // This business's own sales were looked for already, and the receipt number is locked: a clash
    // here is the id, taken by another business.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new SaleIdTaken();
    }
    throw error;
  }

  const stocked = (variantId: string) => variantById.get(variantId)!.sellables.kind === "product";
  await lockItems(
    tx,
    sale.lines.map((line) => line.variantId).filter(stocked),
  );

  for (const [index, line] of sale.lines.entries()) {
    const amounts = cart.lines[index]!;
    const item = await tx.sale_items.create({
      data: {
        tenant_id: tenantId,
        store_id: till.storeId,
        sale_id: sale.id,
        variant_id: line.variantId,
        quantity: line.quantity,
        unit_price: money(line.unitPrice),
        discount_amount: money(amounts.discount),
        bill_discount_share: money(amounts.billShare),
        line_total: money(amounts.net),
      },
      select: { id: true },
    });
    // Made-to-order items aren't counted, so there is no stock to take.
    if (!stocked(line.variantId)) continue;
    const { short } = await takeStock(
      tx,
      actor,
      till.storeId,
      { saleItemId: item.id, variantId: line.variantId, quantity: line.quantity },
      soldAt,
      { allowShort: true },
    );
    if (short > 0) {
      await tx.sale_item_shortfalls.create({
        data: {
          tenant_id: tenantId,
          store_id: till.storeId,
          variant_id: line.variantId,
          sale_item_id: item.id,
          quantity: short,
        },
      });
      flags.add("stock_short", {
        variantId: line.variantId,
        name: line.name,
        sold: toQuantity(line.quantity),
        short,
      });
    }
  }

  // Money goes into accounts in one fixed order, so two uploads can't wait on each other.
  const payments = sale.payments
    .map((payment) => ({
      ...payment,
      accountId: methodById.get(payment.methodId)!.payment_accounts!.id,
    }))
    .sort((a, b) => a.accountId.localeCompare(b.accountId));
  for (const payment of payments) {
    await tx.sale_payments.create({
      data: {
        tenant_id: tenantId,
        store_id: till.storeId,
        sale_id: sale.id,
        payment_method_id: payment.methodId,
        payment_account_id: payment.accountId,
        amount: money(payment.amount),
        tendered_amount: payment.tendered === undefined ? null : toRupees(payment.tendered),
        received_at: soldAt,
        created_by: userId,
      },
    });
  }

  for (const [kind, details] of flags.entries()) {
    await tx.sale_flags.create({
      data: {
        tenant_id: tenantId,
        store_id: till.storeId,
        sale_id: sale.id,
        kind,
        details: { items: details },
      },
    });
  }

  await tx.sales.update({
    where: { id: sale.id },
    data: { sale_number: saleNumber, status: "completed" },
  });
  // Run the database's own completion checks now, so a problem is raised against this sale.
  await tx.$executeRawUnsafe("SET CONSTRAINTS ALL IMMEDIATE");
  await tx.$executeRawUnsafe("SET CONSTRAINTS ALL DEFERRED");

  return {
    id: sale.id,
    result: "saved",
    saleNumber,
    flags: flags
      .entries()
      .map(([kind]) => kind)
      .sort(),
  };
}

/**
 * One sale from an upload, in its own transaction. Never throws: a problem we didn't expect comes
 * back as "retry", so it can't take the rest of the batch with it.
 */
export interface RecordOptions {
  /** Admin's "Try again" on a held sale: the held copy is the one being retried, not an answer. */
  retryingHeld?: boolean;
}

export async function recordTillSale(
  till: UploadingTill,
  raw: unknown,
  options: RecordOptions = {},
): Promise<TillSaleResult> {
  const fields = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const id = typeof fields.id === "string" && UUID.test(fields.id) ? fields.id.toLowerCase() : null;
  if (!id) return rejected(null, "This sale has no valid id.");

  const version = fields.version;
  if (typeof version === "number" && version > TILL_SALE_VERSION) {
    return { id, result: "retry", reason: "This server needs an update before it can take it." };
  }

  // The tenant comes from the paired till; no person is signed in for an upload.
  const asTill = { tenantId: till.tenantId, userId: till.deviceId };
  const lookAgain = () =>
    runInTenantContext(asTill, (tx) =>
      seenBefore(tx, till, id, fields.receiptNumber, fields.total, options),
    );

  try {
    const before = await lookAgain();
    if (before) return before;

    const parsed = tillSaleSchema.safeParse(raw);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return rejected(id, `The sale isn't complete: ${issue?.path.join(".")} ${issue?.message}`);
    }
    const sale: TillSale = { ...parsed.data, id };
    const checked = checkArithmetic(sale);
    if ("problem" in checked) return rejected(id, checked.problem);

    return await runInTenantContext(
      asTill,
      async (tx) => {
        // Two copies of the same sale arriving at once take turns: the second finds the first.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`till-sale:${id}`}, 0))`;
        const meanwhile = await seenBefore(tx, till, id, sale.receiptNumber, sale.total, options);
        return meanwhile ?? save(tx, till, sale, checked.cart, new Date());
      },
      { timeout: SAVE_TIMEOUT_MS, maxWait: SAVE_TIMEOUT_MS },
    );
  } catch (error) {
    if (error instanceof SaleIdTaken) return rejected(id, "This sale id is already in use.");
    console.error(`[pos] saving till sale ${id} failed:`, error);
    return { id, result: "retry", reason: TRY_LATER };
  }
}
