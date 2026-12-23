import type { CapabilityActor } from "@zenzoo/types";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { defineCapability } from "../capability";
import { runInTenantContext, type TenantTx } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { UserFacingError } from "../../shared/errors";
import { STOCK_MOVEMENT_SELECT } from "../stock/dto";

export const MAX_MOVEMENTS_PAGE_SIZE = 100;

/** The tab's filters. "opening" is the item's very first movement; any later hand-made batch is "added". */
export const MOVEMENT_KINDS = [
  "sold",
  "returned",
  "purchased",
  "opening",
  "removed",
  "added",
] as const;
export type MovementKind = (typeof MOVEMENT_KINDS)[number];

const SIGN: Record<string, 1 | -1> = {
  PURCHASED: 1,
  OPENING_STOCK: 1,
  ADJUSTMENT_IN: 1,
  ADJUSTMENT_OUT: -1,
  SOLD: -1,
  SALE_RETURN: 1,
  SOLD_REVERSAL: 1,
};

export interface ListStockMovementsPageInput {
  variantId: string;
  kind?: MovementKind;
  page?: number;
  pageSize?: number;
}

export interface MovementRowDto {
  id: string;
  movementType: string;
  kind: MovementKind;
  /** Signed: stock in is positive, stock out negative. Decimal text, exact. */
  quantity: string;
  unitCost: string;
  /** quantity × the batch's cost, signed, to 2 decimals. */
  costValue: string;
  batchId: string;
  referenceType: string | null;
  reason: string | null;
  occurredAt: string;
}

/** Totals over the whole history, not just one page. Decimal text, exact. */
export interface MovementTotalsDto {
  purchased: string;
  opening: string;
  /** Sales minus returns. */
  sold: string;
  removed: string;
  added: string;
}

export interface StockMovementsPageDto {
  items: MovementRowDto[];
  total: number;
  page: number;
  pageSize: number;
  totals: MovementTotalsDto;
}

function wholeNumber(value: unknown, name: string, fallback: number): number {
  if (value === undefined || value === null || value === "") return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1)
    throw new UserFacingError(`"${name}" must be a whole number from 1.`);
  return n;
}

const text = (d: Prisma.Decimal) => d.toString();

export async function listStockMovementsPageInTx(
  tx: TenantTx,
  actor: CapabilityActor,
  input: ListStockMovementsPageInput,
): Promise<StockMovementsPageDto> {
  const pageSize = wholeNumber(input.pageSize, "pageSize", 25);
  if (pageSize > MAX_MOVEMENTS_PAGE_SIZE)
    throw new UserFacingError(`"pageSize" can be at most ${MAX_MOVEMENTS_PAGE_SIZE}.`);
  const asked = wholeNumber(input.page, "page", 1);
  if (input.kind !== undefined && !MOVEMENT_KINDS.includes(input.kind))
    throw new UserFacingError("Choose a movement type to show.");

  const variant = await tx.variants.findFirst({
    where: { id: input.variantId, tenant_id: actor.tenantId },
    select: { store_id: true },
  });
  if (!variant) throw new UserFacingError("That variant doesn't exist.");
  await assertStoreAccess(actor, variant.store_id);

  const base = {
    tenant_id: actor.tenantId,
    store_id: variant.store_id,
    variant_id: input.variantId,
  };
  // Ids follow the order of entry (dates don't: a purchase entered later can carry an earlier date),
  // so the smallest id is the first thing ever entered for the item.
  const first = await tx.stock_movements.findFirst({
    where: base,
    orderBy: { id: "asc" },
    select: { id: true, movement_type: true, quantity: true },
  });
  const openingId = first?.movement_type === "OPENING_STOCK" ? first.id : null;

  const sums = await tx.stock_movements.groupBy({
    by: ["movement_type"],
    where: base,
    _sum: { quantity: true },
  });
  const sum = (type: string) =>
    sums.find((row) => row.movement_type === type)?._sum.quantity ?? new Prisma.Decimal(0);
  const opening = openingId && first ? first.quantity : new Prisma.Decimal(0);
  const totals: MovementTotalsDto = {
    purchased: text(sum("PURCHASED")),
    opening: text(opening),
    sold: text(sum("SOLD").minus(sum("SALE_RETURN")).minus(sum("SOLD_REVERSAL"))),
    removed: text(sum("ADJUSTMENT_OUT")),
    added: text(sum("ADJUSTMENT_IN").plus(sum("OPENING_STOCK")).minus(opening)),
  };

  const noOpening = openingId ? { id: { not: openingId } } : {};
  const kindWhere: Record<MovementKind, Prisma.stock_movementsWhereInput> = {
    sold: { movement_type: "SOLD" },
    returned: { movement_type: { in: ["SALE_RETURN", "SOLD_REVERSAL"] } },
    purchased: { movement_type: "PURCHASED" },
    opening: openingId ? { id: openingId } : { id: { in: [] } },
    removed: { movement_type: "ADJUSTMENT_OUT" },
    added: {
      OR: [{ movement_type: "ADJUSTMENT_IN" }, { movement_type: "OPENING_STOCK", ...noOpening }],
    },
  };
  const where: Prisma.stock_movementsWhereInput = input.kind
    ? { ...base, ...kindWhere[input.kind] }
    : base;

  const total = await tx.stock_movements.count({ where });
  const page = Math.min(asked, Math.max(1, Math.ceil(total / pageSize)));
  const rows =
    total === 0
      ? []
      : await tx.stock_movements.findMany({
          where,
          orderBy: [{ occurred_at: "desc" }, { id: "desc" }],
          skip: (page - 1) * pageSize,
          take: pageSize,
          select: STOCK_MOVEMENT_SELECT,
        });

  const items = rows.map((row): MovementRowDto => {
    const signed = row.quantity.times(SIGN[row.movement_type] ?? 1);
    const kind: MovementKind =
      row.movement_type === "OPENING_STOCK"
        ? row.id === openingId
          ? "opening"
          : "added"
        : row.movement_type === "ADJUSTMENT_IN"
          ? "added"
          : row.movement_type === "ADJUSTMENT_OUT"
            ? "removed"
            : row.movement_type === "SOLD"
              ? "sold"
              : row.movement_type === "PURCHASED"
                ? "purchased"
                : "returned";
    return {
      id: row.id,
      movementType: row.movement_type,
      kind,
      quantity: text(signed),
      unitCost: row.inventory_batches.unit_cost.toString(),
      costValue: signed.times(row.inventory_batches.unit_cost).toFixed(2),
      batchId: row.batch_id,
      referenceType: row.reference_type,
      reason: row.reason,
      occurredAt: row.occurred_at.toISOString(),
    };
  });
  return { items, total, page, pageSize, totals };
}

export const listStockMovementsPage = defineCapability<
  ListStockMovementsPageInput,
  StockMovementsPageDto
>({
  name: "listStockMovementsPage",
  kind: "read",
  description:
    'One page of a product variant\'s stock movements, newest first, with totals over its whole history: purchased, opening stock, sold (sales minus returns), removed (used/out) and added by hand. Each movement has its kind, signed quantity (stock out is negative), cost per unit, cost value, reason and when it happened. Filter with kind: sold, returned, purchased, opening, removed or added. pageSize up to 100; total says how many match. Quantities are exact decimal text such as "2.5".',
  input: z.object({
    variantId: z.string().describe("The product variant's id."),
    kind: z.enum(MOVEMENT_KINDS).optional().describe("Only this kind of movement."),
    page: z.number().int().min(1).optional().describe("1 for the first page."),
    pageSize: z
      .number()
      .int()
      .min(1)
      .max(MAX_MOVEMENTS_PAGE_SIZE)
      .optional()
      .describe("Movements per page, up to 100. Default 25."),
  }),
  requiredPermission: "stocks:view",
  async handler(actor, input) {
    if (!/^[0-9a-f-]{36}$/i.test(input.variantId))
      throw new UserFacingError("That variant doesn't exist.");
    return runInTenantContext(actor, (tx) => listStockMovementsPageInTx(tx, actor, input));
  },
});
