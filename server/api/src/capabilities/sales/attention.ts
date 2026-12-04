import { toRupees } from "@zenzoo/pricing";
import { z } from "zod";
import { UserFacingError } from "../../shared/errors";
import { toQuantity } from "../../shared/quantity";
import { assertStoreAccess } from "../../shared/storeAccess";
import { runInTenantContext } from "../../shared/tenantContext";
import { defineCapability, NotFoundError } from "../capability";
import { recordTillSale } from "./recordTillSale";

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
  lines: { name: string; quantity: number; unitPrice: string }[];
  payments: { name: string; amount: string }[];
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
      name: text(line.name, "Item"),
      quantity: typeof line.quantity === "number" ? line.quantity : 0,
      unitPrice: paise(line.unitPrice) ?? "0.00",
    })),
    payments: list(sale.payments).map((payment) => ({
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
        held: held.map((row) => ({
          id: row.id,
          tillName: row.pos_devices.name,
          reason: row.reason,
          receivedAt: row.received_at.toISOString(),
          ...readHeld(row.payload),
        })),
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

export const retryHeldSale = defineCapability<{ storeId: string; id: string }, RetryHeldResult>({
  name: "retryHeldSale",
  kind: "action",
  requiredPermission: "sales:edit",
  async handler(actor, input) {
    await assertStoreAccess(actor, input.storeId, { allowInactive: true });
    const held = await findHeld(actor, input.storeId, input.id);
    if (held.resolved_at) return { outcome: "already_resolved" };

    // The same checks as an upload from the till that made it.
    const result = await recordTillSale(
      { deviceId: held.pos_device_id, tenantId: actor.tenantId, storeId: input.storeId },
      held.payload,
      { retryingHeld: true },
    );

    if ("reason" in result) return { outcome: result.result, reason: result.reason };

    await runInTenantContext(actor, (tx) =>
      tx.held_sales.updateMany({
        where: { id: input.id, tenant_id: actor.tenantId, resolved_at: null },
        data: { resolved_at: new Date(), resolved_by: actor.userId, resolution: "saved" },
      }),
    );
    return { outcome: "saved", saleNumber: result.saleNumber, flags: result.flags };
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
