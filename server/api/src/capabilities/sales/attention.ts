import { toRupees } from "@zenzoo/pricing";
import { z } from "zod";
import { UserFacingError } from "../../shared/errors";
import { toQuantity } from "../../shared/quantity";
import { assertStoreAccess } from "../../shared/storeAccess";
import { runInTenantContext, type TenantTx } from "../../shared/tenantContext";
import { defineCapability, NotFoundError } from "../capability";
import { applySwaps, type HeldSwaps } from "./heldSwaps";
import { recordTillSale } from "./recordTillSale";
import { paymentOptionsInTx } from "../reads/listTillPaymentOptions";

/**
 * Till sales that need someone to look (docs/pos-step-e-logic.md): sales the server flagged, sales
 * it held because they couldn't be saved, and stock still owed to till sales. Seeing them needs
 * Sales: view; dealing with them needs Sales: edit. A completed sale is never changed here.
 */

const LIST_LIMIT = 200;
const MAX_NOTE = 500;

export interface AttentionFlagDto {
  id: string;
  kind: string;
  /** What the server noted, e.g. { items: [{ name, tillPrice, serverPrice }] }. Paise are paise. */
  details: unknown;
  createdAt: string;
}

export interface FlaggedSaleDto {
  saleId: string;
  number: string | null;
  printedNumber: string | null;
  soldAt: string;
  total: string;
  status: "completed" | "voided" | "draft";
  tillName: string | null;
  flags: AttentionFlagDto[];
}

export interface HeldSaleDto {
  id: string;
  tillName: string;
  receiptNumber: string | null;
  soldAt: string | null;
  total: string | null;
  reason: string;
  receivedAt: string;
  /** missing: the store has no such item, so one must be chosen (or created) to stand in. */
  lines: {
    variantId: string;
    name: string;
    quantity: number;
    unitPrice: string;
    missing: boolean;
  }[];
  /** missing: not a method of this store, or it has no account the store can use. */
  payments: { methodId: string; name: string; amount: string; missing: boolean }[];
}

export interface OwedStockDto {
  shortfallId: string;
  saleId: string;
  saleNumber: string | null;
  itemName: string;
  unit: string;
  owed: number;
  since: string;
}

export interface SaleAttentionDto {
  flagged: FlaggedSaleDto[];
  held: HeldSaleDto[];
  owed: OwedStockDto[];
}

export interface AttentionCountDto {
  /** Sales with at least one open flag. */
  flagged: number;
  held: number;
  /** Lines of till sales still owed stock. */
  owed: number;
}

const storeInput = z.object({ storeId: z.string() });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (value: string) => UUID.test(value);
const paise = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? toRupees(value).toFixed(2) : null;
const text = (value: unknown, fallback = "") => (typeof value === "string" ? value : fallback);

/** A held sale's copy, as far as it can be read: it was never checked, so nothing is trusted. */
function readHeld(payload: unknown) {
  const sale = (typeof payload === "object" && payload !== null ? payload : {}) as Record<
    string,
    unknown
  >;
  const list = (value: unknown) =>
    (Array.isArray(value) ? value : []).filter(
      (item): item is Record<string, unknown> => typeof item === "object" && item !== null,
    );
  return {
    receiptNumber: text(sale.receiptNumber) || null,
    soldAt: text(sale.soldAt) || null,
    total: paise(sale.total),
    lines: list(sale.lines).map((line) => ({
      variantId: text(line.variantId),
      name: text(line.name, "Item"),
      quantity: typeof line.quantity === "number" ? line.quantity : 0,
      unitPrice: paise(line.unitPrice) ?? "0.00",
    })),
    payments: list(sale.payments).map((payment) => ({
      methodId: text(payment.methodId),
      name: text(payment.name, "Payment"),
      amount: paise(payment.amount) ?? "0.00",
    })),
  };
}

export const listSaleAttention = defineCapability<{ storeId: string }, SaleAttentionDto>({
  name: "listSaleAttention",
  kind: "read",
  input: storeInput,
  requiredPermission: "sales:view",
  async handler(actor, input) {
    await assertStoreAccess(actor, input.storeId, { allowInactive: true });
    return runInTenantContext(actor, async (tx) => {
      const where = { tenant_id: actor.tenantId, store_id: input.storeId };
      const sales = await tx.sales.findMany({
        where: { ...where, sale_flags: { some: { resolved_at: null } } },
        orderBy: [{ sold_at: "desc" }, { id: "desc" }],
        take: LIST_LIMIT,
        select: {
          id: true,
          sale_number: true,
          printed_receipt_number: true,
          sold_at: true,
          total_amount: true,
          status: true,
          pos_devices: { select: { name: true } },
          sale_flags: {
            where: { resolved_at: null },
            orderBy: { kind: "asc" },
            select: { id: true, kind: true, details: true, created_at: true },
          },
        },
      });
      const held = await tx.held_sales.findMany({
        where: { ...where, resolved_at: null },
        orderBy: { received_at: "desc" },
        take: LIST_LIMIT,
        select: {
          id: true,
          reason: true,
          payload: true,
          received_at: true,
          pos_devices: { select: { name: true } },
        },
      });
      const owed = await tx.sale_item_shortfalls.findMany({
        where: { ...where, closed_at: null },
        orderBy: { created_at: "asc" },
        take: LIST_LIMIT,
        select: {
          id: true,
          quantity: true,
          filled_quantity: true,
          created_at: true,
          sale_items: {
            select: {
              sale_id: true,
              sales: { select: { sale_number: true } },
              variants: {
                select: {
                  name: true,
                  units: { select: { code: true } },
                  sellables: { select: { name: true } },
                },
              },
            },
          },
        },
      });

      // Which of the held sales' items and methods this store doesn't have: those need a stand-in.
      const heldCopies = held.map((row) => readHeld(row.payload));
      const variantIds = [...new Set(heldCopies.flatMap((c) => c.lines.map((l) => l.variantId)))];
      const methodIds = [...new Set(heldCopies.flatMap((c) => c.payments.map((p) => p.methodId)))];
      const knownVariants = new Set(
        (
          await tx.variants.findMany({
            where: { ...where, id: { in: variantIds.filter(isUuid) } },
            select: { id: true },
          })
        ).map((variant) => variant.id),
      );
      const usable = (row: { scope: string; store_id: string | null }) =>
        row.scope === "global" || row.store_id === input.storeId;
      const knownMethods = new Set(
        (
          await tx.payment_methods.findMany({
            where: { tenant_id: actor.tenantId, id: { in: methodIds.filter(isUuid) } },
            select: {
              id: true,
              scope: true,
              store_id: true,
              payment_accounts: { select: { scope: true, store_id: true } },
            },
          })
        )
          .filter(
            (method) =>
              usable(method) && method.payment_accounts && usable(method.payment_accounts),
          )
          .map((method) => method.id),
      );

      return {
        flagged: sales.map((sale) => ({
          saleId: sale.id,
          number: sale.sale_number,
          printedNumber: sale.printed_receipt_number,
          soldAt: sale.sold_at.toISOString(),
          total: sale.total_amount.toFixed(2),
          status:
            sale.status === "voided" ? "voided" : sale.status === "draft" ? "draft" : "completed",
          tillName: sale.pos_devices?.name ?? null,
          flags: sale.sale_flags.map((flag) => ({
            id: flag.id,
            kind: flag.kind,
            details: flag.details,
            createdAt: flag.created_at.toISOString(),
          })),
        })),
        held: held.map((row, index) => {
          const copy = heldCopies[index]!;
          return {
            id: row.id,
            tillName: row.pos_devices.name,
            reason: row.reason,
            receivedAt: row.received_at.toISOString(),
            ...copy,
            lines: copy.lines.map((line) => ({
              ...line,
              missing: !knownVariants.has(line.variantId),
            })),
            payments: copy.payments.map((payment) => ({
              ...payment,
              missing: !knownMethods.has(payment.methodId),
            })),
          };
        }),
        owed: owed.map((row) => {
          const variant = row.sale_items.variants;
          const product = variant.sellables.name;
          return {
            shortfallId: row.id,
            saleId: row.sale_items.sale_id,
            saleNumber: row.sale_items.sales.sale_number,
            itemName: variant.name === product ? product : `${product} - ${variant.name}`,
            unit: variant.units.code,
            owed:
              Math.round((toQuantity(row.quantity) - toQuantity(row.filled_quantity)) * 1000) /
              1000,
            since: row.created_at.toISOString(),
          };
        }),
      };
    });
  },
});

export const countSaleAttention = defineCapability<{ storeId: string }, AttentionCountDto>({
  name: "countSaleAttention",
  kind: "read",
  input: storeInput,
  requiredPermission: "sales:view",
  async handler(actor, input) {
    await assertStoreAccess(actor, input.storeId, { allowInactive: true });
    return runInTenantContext(actor, async (tx) => {
      const where = { tenant_id: actor.tenantId, store_id: input.storeId };
      const [flagged, held, owed] = await Promise.all([
        tx.sales.count({ where: { ...where, sale_flags: { some: { resolved_at: null } } } }),
        tx.held_sales.count({ where: { ...where, resolved_at: null } }),
        tx.sale_item_shortfalls.count({ where: { ...where, closed_at: null } }),
      ]);
      return { flagged, held, owed };
    });
  },
});

function cleanNote(note: unknown, required: boolean): string | null {
  const value = typeof note === "string" ? note.trim() : "";
  if (!value) {
    if (required) throw new UserFacingError("Add a note saying how it was dealt with.");
    return null;
  }
  if (value.length > MAX_NOTE) throw new UserFacingError("That note is too long.");
  return value;
}

export interface CheckFlagResult {
  id: string;
  /** True when someone had already checked it. */
  alreadyChecked: boolean;
}

export const checkSaleFlag = defineCapability<
  { storeId: string; flagId: string; note?: string },
  CheckFlagResult
>({
  name: "checkSaleFlag",
  kind: "action",
  requiredPermission: "sales:edit",
  async handler(actor, input) {
    await assertStoreAccess(actor, input.storeId, { allowInactive: true });
    const note = cleanNote(input.note, false);
    return runInTenantContext(actor, async (tx) => {
      const where = { id: input.flagId, tenant_id: actor.tenantId, store_id: input.storeId };
      const changed = await tx.sale_flags.updateMany({
        where: { ...where, resolved_at: null },
        data: { resolved_at: new Date(), resolved_by: actor.userId, resolution_note: note },
      });
      if (changed.count > 0) return { id: input.flagId, alreadyChecked: false };
      const flag = await tx.sale_flags.findFirst({ where, select: { id: true } });
      if (!flag) throw new NotFoundError("That flag doesn't exist.");
      return { id: input.flagId, alreadyChecked: true };
    });
  },
});

export interface RetryHeldResult {
  outcome: "saved" | "held" | "rejected" | "retry" | "already_resolved";
  /** The sale's number, once saved. */
  saleNumber?: string;
  flags?: string[];
  /** Why it still couldn't be saved. */
  reason?: string;
}

async function findHeld(actor: { tenantId: string; userId: string }, storeId: string, id: string) {
  const held = await runInTenantContext(actor, (tx) =>
    tx.held_sales.findFirst({
      where: { id, tenant_id: actor.tenantId, store_id: storeId },
      select: { pos_device_id: true, payload: true, resolved_at: true },
    }),
  );
  if (!held) throw new NotFoundError("That held sale doesn't exist.");
  return held;
}

const swapList = z
  .array(z.object({ from: z.string().max(100), to: z.string().regex(UUID) }))
  .max(200)
  .optional();
const swapsInput = z.object({ items: swapList, methods: swapList });

export const retryHeldSale = defineCapability<
  { storeId: string; id: string } & HeldSwaps,
  RetryHeldResult
>({
  name: "retryHeldSale",
  kind: "action",
  requiredPermission: "sales:edit",
  async handler(actor, input) {
    await assertStoreAccess(actor, input.storeId, { allowInactive: true });
    const parsedSwaps = swapsInput.safeParse({ items: input.items, methods: input.methods });
    if (!parsedSwaps.success) throw new UserFacingError("Those choices aren't valid.");
    const swaps = parsedSwaps.data;
    const held = await findHeld(actor, input.storeId, input.id);
    if (held.resolved_at) return { outcome: "already_resolved" };

    // Any stand-ins chosen go into the copy that is tried; the held copy stays as the till sent it.
    const swapped = applySwaps(held.payload, swaps);
    if ("problem" in swapped) throw new UserFacingError(swapped.problem);

    // The same checks as an upload from the till that made it.
    const result = await recordTillSale(
      { deviceId: held.pos_device_id, tenantId: actor.tenantId, storeId: input.storeId },
      swapped.payload,
      { retryingHeld: true },
    );

    if ("reason" in result) return { outcome: result.result, reason: result.reason };

    await runInTenantContext(actor, async (tx) => {
      const details = await swapDetails(tx, actor.tenantId, held.payload, swaps);
      await tx.held_sales.updateMany({
        where: { id: input.id, tenant_id: actor.tenantId, resolved_at: null },
        data: {
          resolved_at: new Date(),
          resolved_by: actor.userId,
          resolution: "saved",
          resolution_details: details ?? undefined,
        },
      });
    });
    return { outcome: "saved", saleNumber: result.saleNumber, flags: result.flags };
  },
});

/** What was swapped for what, by name, kept on the held sale once it is saved; null for none. */
async function swapDetails(tx: TenantTx, tenantId: string, payload: unknown, swaps: HeldSwaps) {
  const items = swaps.items ?? [];
  const methods = swaps.methods ?? [];
  if (items.length === 0 && methods.length === 0) return null;
  const copy = readHeld(payload);
  const [variants, methodRows] = await Promise.all([
    tx.variants.findMany({
      where: { tenant_id: tenantId, id: { in: items.map((swap) => swap.to) } },
      select: { id: true, name: true, sellables: { select: { name: true } } },
    }),
    tx.payment_methods.findMany({
      where: { tenant_id: tenantId, id: { in: methods.map((swap) => swap.to) } },
      select: { id: true, name: true },
    }),
  ]);
  const itemName = (id: string) => {
    const variant = variants.find((row) => row.id === id);
    if (!variant) return "?";
    return variant.name === variant.sellables.name
      ? variant.name
      : `${variant.sellables.name} - ${variant.name}`;
  };
  return {
    items: items.map((swap) => ({
      from: { id: swap.from, name: copy.lines.find((l) => l.variantId === swap.from)?.name ?? "?" },
      to: { id: swap.to, name: itemName(swap.to) },
    })),
    methods: methods.map((swap) => ({
      from: {
        id: swap.from,
        name: copy.payments.find((p) => p.methodId === swap.from)?.name ?? "?",
      },
      to: { id: swap.to, name: methodRows.find((row) => row.id === swap.to)?.name ?? "?" },
    })),
  };
}

export interface HeldSaleChoicesDto {
  /** The store's active items, one row per active variant, to stand in for a missing one. */
  items: { variantId: string; name: string; price: string; unit: string }[];
  /** The store's active payment methods, each with the account its money lands in. */
  methods: { id: string; name: string; accountName: string | null }[];
}

/** What a held sale's missing item or payment method can be swapped for. */
export const listHeldSaleChoices = defineCapability<{ storeId: string }, HeldSaleChoicesDto>({
  name: "listHeldSaleChoices",
  kind: "read",
  input: storeInput,
  requiredPermission: "sales:edit",
  async handler(actor, input) {
    await assertStoreAccess(actor, input.storeId, { allowInactive: true });
    return runInTenantContext(actor, async (tx) => {
      const sellables = await tx.sellables.findMany({
        where: { tenant_id: actor.tenantId, store_id: input.storeId, status: "active" },
        orderBy: { name: "asc" },
        select: {
          name: true,
          variants: {
            where: { status: "active" },
            orderBy: { created_at: "asc" },
            select: { id: true, name: true, base_price: true, units: { select: { code: true } } },
          },
        },
      });
      const options = await paymentOptionsInTx(tx, actor, input.storeId);
      const accountName = new Map(options.accounts.map((account) => [account.id, account.name]));
      return {
        items: sellables.flatMap((sellable) =>
          sellable.variants.map((variant) => ({
            variantId: variant.id,
            name:
              sellable.variants.length > 1 ? `${sellable.name} - ${variant.name}` : sellable.name,
            price: variant.base_price.toFixed(2),
            unit: variant.units.code,
          })),
        ),
        methods: options.methods
          .filter((method) => method.accountId && accountName.has(method.accountId))
          .map((method) => ({
            id: method.id,
            name: method.name,
            accountName: accountName.get(method.accountId!) ?? null,
          })),
      };
    });
  },
});

export const settleHeldSale = defineCapability<
  { storeId: string; id: string; note: string },
  { id: string; alreadyResolved: boolean }
>({
  name: "settleHeldSale",
  kind: "action",
  requiredPermission: "sales:edit",
  async handler(actor, input) {
    await assertStoreAccess(actor, input.storeId, { allowInactive: true });
    const note = cleanNote(input.note, true);
    return runInTenantContext(actor, async (tx) => {
      const where = { id: input.id, tenant_id: actor.tenantId, store_id: input.storeId };
      const changed = await tx.held_sales.updateMany({
        where: { ...where, resolved_at: null },
        data: {
          resolved_at: new Date(),
          resolved_by: actor.userId,
          resolution: "settled",
          resolution_note: note,
        },
      });
      if (changed.count > 0) return { id: input.id, alreadyResolved: false };
      const held = await tx.held_sales.findFirst({ where, select: { id: true } });
      if (!held) throw new NotFoundError("That held sale doesn't exist.");
      return { id: input.id, alreadyResolved: true };
    });
  },
});

/** Units of one item still owed to till sales: shown beside its stock. */
export const getVariantOwed = defineCapability<{ variantId: string }, { owed: number }>({
  name: "getVariantOwed",
  kind: "read",
  requiredPermission: "stocks:view",
  async handler(actor, input) {
    const variant = await runInTenantContext(actor, (tx) =>
      tx.variants.findFirst({
        where: { id: input.variantId, tenant_id: actor.tenantId },
        select: { store_id: true },
      }),
    );
    if (!variant) throw new NotFoundError("That item doesn't exist.");
    await assertStoreAccess(actor, variant.store_id, { allowInactive: true });
    return runInTenantContext(actor, async (tx) => {
      const rows = await tx.sale_item_shortfalls.findMany({
        where: { tenant_id: actor.tenantId, variant_id: input.variantId, closed_at: null },
        select: { quantity: true, filled_quantity: true },
      });
      const owed = rows.reduce(
        (sum, row) => sum + toQuantity(row.quantity) - toQuantity(row.filled_quantity),
        0,
      );
      return { owed: Math.round(owed * 1000) / 1000 };
    });
  },
});
