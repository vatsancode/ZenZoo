import type { CapabilityActor } from "@zenzoo/types";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { defineCapability } from "../capability";
import { runInTenantContext, type TenantTx } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { UserFacingError } from "../../shared/errors";
import { PRODUCT_SELECT, toProductDto, type ProductDto } from "../products/dto";

export const MAX_STOCK_PAGE_SIZE = 50;

export interface ListStockPageInput {
  storeId: string;
  /** Product name, variant name or SKU. */
  q?: string;
  /** 1 for the first page. */
  page?: number;
  /** Products per page, 1 to 50. Default 10. */
  pageSize?: number;
}

export interface StockRowDto extends ProductDto {
  /** Units on hand across the product's variants, in its unit. */
  onHand: number;
  /** "out_of_stock" at 0, otherwise "in_stock". */
  stockStatus: "in_stock" | "out_of_stock";
  /** Units on hand per variant id. */
  variantStock: Record<string, number>;
}

export interface StockPageDto {
  items: StockRowDto[];
  /** How many products match, across every page. */
  total: number;
  /** The page sent: asking past the last page gets the last one. */
  page: number;
  pageSize: number;
}

function wholeNumber(value: unknown, name: string, fallback: number): number {
  if (value === undefined || value === null || value === "") return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1)
    throw new UserFacingError(`"${name}" must be a whole number from 1.`);
  return n;
}

/** The products the search means, at one store. */
export function stockWhere(
  tenantId: string,
  input: ListStockPageInput,
): Prisma.sellablesWhereInput {
  const q = (input.q ?? "").trim();
  // Prisma passes % and _ through to LIKE as wildcards, so they are escaped to mean themselves.
  const has = { contains: q.replace(/[\\%_]/g, (c) => `\\${c}`), mode: "insensitive" as const };
  return {
    tenant_id: tenantId,
    store_id: input.storeId,
    kind: "product",
    ...(q
      ? {
          OR: [{ name: has }, { variants: { some: { OR: [{ name: has }, { sku: has }] } } }],
        }
      : {}),
  };
}

/** Adds each product's stock - total, status and per variant - counting only these products' variants. */
export async function withStock(
  tx: TenantTx,
  tenantId: string,
  storeId: string,
  products: ProductDto[],
): Promise<StockRowDto[]> {
  const variantIds = products.flatMap((product) => product.variants.map((variant) => variant.id));
  // Added up exactly, so decimal units like kg stay exact.
  const sums = await tx.inventory_batches.groupBy({
    by: ["variant_id"],
    where: { tenant_id: tenantId, store_id: storeId, variant_id: { in: variantIds } },
    _sum: { available_quantity: true },
  });
  const byVariant = new Map(
    sums.map((row) => [row.variant_id, row._sum.available_quantity ?? new Prisma.Decimal(0)]),
  );
  return products.map((product) => {
    let onHand = new Prisma.Decimal(0);
    const variantStock: Record<string, number> = {};
    for (const variant of product.variants) {
      const amount = byVariant.get(variant.id) ?? new Prisma.Decimal(0);
      variantStock[variant.id] = amount.toNumber();
      onHand = onHand.plus(amount);
    }
    return {
      ...product,
      onHand: onHand.toNumber(),
      stockStatus: onHand.gt(0) ? ("in_stock" as const) : ("out_of_stock" as const),
      variantStock,
    };
  });
}

/** One page of the stock list, against an open transaction (so it can be tested without committing). */
export async function listStockPageInTx(
  tx: TenantTx,
  actor: CapabilityActor,
  input: ListStockPageInput,
): Promise<StockPageDto> {
  const pageSize = wholeNumber(input.pageSize, "pageSize", 10);
  if (pageSize > MAX_STOCK_PAGE_SIZE)
    throw new UserFacingError(`"pageSize" can be at most ${MAX_STOCK_PAGE_SIZE}.`);
  const asked = wholeNumber(input.page, "page", 1);
  const where = stockWhere(actor.tenantId, input);
  const total = await tx.sellables.count({ where });
  const page = Math.min(asked, Math.max(1, Math.ceil(total / pageSize)));
  if (total === 0) return { items: [], total, page, pageSize };

  // Same order as the full product list: by name; id breaks ties so pages never overlap.
  const rows = await tx.sellables.findMany({
    where,
    orderBy: [{ name: "asc" }, { id: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: PRODUCT_SELECT,
  });
  const items = await withStock(tx, actor.tenantId, input.storeId, rows.map(toProductDto));
  return { items, total, page, pageSize };
}

export const listStockPage = defineCapability<ListStockPageInput, StockPageDto>({
  name: "listStockPage",
  kind: "read",
  description:
    "The stock list of one store, one page at a time, by product name: each product with its variants (id, name, sku, unit, basePrice), units on hand in total and per variant, and whether it is in stock or out of stock. Search with q (product name, variant name or SKU). pageSize up to 50; total says how many match, so ask for the next page while there are more. Get storeId from listStores.",
  input: z.object({
    storeId: z.string().describe("The store's id, from listStores."),
    q: z.string().optional().describe("Product name, variant name or SKU."),
    page: z.number().int().min(1).optional().describe("1 for the first page."),
    pageSize: z
      .number()
      .int()
      .min(1)
      .max(MAX_STOCK_PAGE_SIZE)
      .optional()
      .describe("Products per page, up to 50. Default 10."),
  }),
  requiredPermission: "stocks:view",
  async handler(actor, input) {
    await assertStoreAccess(actor, input.storeId);
    return runInTenantContext(actor, (tx) => listStockPageInTx(tx, actor, input));
  },
});
