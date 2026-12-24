import type { CapabilityActor } from "@zenzoo/types";
import { z } from "zod";
import { defineCapability } from "../capability";
import { runInTenantContext, type TenantTx } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { UserFacingError } from "../../shared/errors";
import { SALE_SELECT, toSaleDto, type SaleDto } from "../sales/dto";
import {
  SALES_ORDER,
  SalesSummer,
  salesWhere,
  type SalesFilterInput,
  type SalesSummaryDto,
} from "../sales/salesFilter";

export const MAX_PAGE_SIZE = 50;

export interface ListSalesPageInput extends SalesFilterInput {
  /** 1 for the first page. */
  page?: number;
  /** Sales per page, 1 to 50. Default 10. */
  pageSize?: number;
}

export interface SalesPageDto {
  items: SaleDto[];
  /** How many sales match, across every page. */
  total: number;
  /** The page sent: asking past the last page gets the last one. */
  page: number;
  pageSize: number;
}

const filterShape = {
  storeId: z.string().describe("The store's id, from listStores."),
  q: z.string().optional().describe("Invoice number, customer name, or an item's name or code."),
  from: z.string().optional().describe("Sold on or after this day, YYYY-MM-DD."),
  to: z.string().optional().describe("Sold on or before this day, YYYY-MM-DD."),
  methods: z.array(z.string()).optional().describe("Payment method codes, such as CASH or UPI."),
  accounts: z.array(z.string()).optional().describe("Account ids money was received into."),
  categories: z
    .array(z.string())
    .optional()
    .describe(
      "Main product category names: sales with at least one item from any of them or their subcategories. A subcategory's own name matches nothing.",
    ),
  includeVoided: z.boolean().optional().describe("Include cancelled sales."),
  timeZone: z.string().optional().describe("The shop's time zone, such as Asia/Kolkata."),
};

function wholeNumber(value: unknown, name: string, fallback: number): number {
  if (value === undefined || value === null || value === "") return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1)
    throw new UserFacingError(`"${name}" must be a whole number from 1.`);
  return n;
}

/** One page of the list, against an open transaction (so it can be tested without committing). */
export async function listSalesPageInTx(
  tx: TenantTx,
  actor: CapabilityActor,
  input: ListSalesPageInput,
): Promise<SalesPageDto> {
  const pageSize = wholeNumber(input.pageSize, "pageSize", 10);
  if (pageSize > MAX_PAGE_SIZE)
    throw new UserFacingError(`"pageSize" can be at most ${MAX_PAGE_SIZE}.`);
  const asked = wholeNumber(input.page, "page", 1);
  const where = salesWhere(actor.tenantId, input);
  const total = await tx.sales.count({ where });
  const page = Math.min(asked, Math.max(1, Math.ceil(total / pageSize)));
  const rows =
    total === 0
      ? []
      : await tx.sales.findMany({
          where,
          orderBy: SALES_ORDER,
          skip: (page - 1) * pageSize,
          take: pageSize,
          select: SALE_SELECT,
        });
  return { items: rows.map(toSaleDto), total, page, pageSize };
}

const BATCH = 500;

/** Every matching sale, newest first, read in batches so a big shop never loads all at once. */
export async function eachMatchingSale(
  tx: TenantTx,
  actor: CapabilityActor,
  input: SalesFilterInput,
  visit: (sale: SaleDto) => void,
): Promise<void> {
  const where = salesWhere(actor.tenantId, input);
  let cursor: string | undefined;
  for (;;) {
    const rows = await tx.sales.findMany({
      where,
      orderBy: SALES_ORDER,
      take: BATCH,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      select: SALE_SELECT,
    });
    for (const row of rows) visit(toSaleDto(row));
    if (rows.length < BATCH) break;
    cursor = rows[rows.length - 1]!.id;
  }
}

/** The figures over every matching sale. */
export async function getSalesSummaryInTx(
  tx: TenantTx,
  actor: CapabilityActor,
  input: SalesFilterInput,
): Promise<SalesSummaryDto> {
  const summer = new SalesSummer();
  await eachMatchingSale(tx, actor, input, (sale) => summer.add(sale));
  return summer.result();
}

export const listSales = defineCapability<ListSalesPageInput, SalesPageDto>({
  name: "listSales",
  kind: "read",
  description:
    "One page of a store's sales, newest first, each with its lines, payments and returns, plus `total` - how many sales match in all. Pages hold up to 50 (pageSize, default 10); while page x pageSize is below total there are more, so ask for the next page. For totals over many sales (revenue, profit, refunds, units) use getSalesSummary instead of adding up pages. Get storeId from listStores. Narrow by search text (invoice number, customer name, item name or code), shop days (YYYY-MM-DD, pass timeZone such as Asia/Kolkata, or days are UTC), payment method codes (CASH, UPI, STORE_CREDIT, ON_ACCOUNT...), account ids and main product category names (subcategories included). Cancelled sales are left out unless includeVoided is true. Money amounts are decimal text in rupees.",
  input: z.object({
    ...filterShape,
    page: z.number().int().min(1).optional().describe("Page number, from 1."),
    pageSize: z.number().int().min(1).max(MAX_PAGE_SIZE).optional().describe("Sales per page."),
  }),
  requiredPermission: "sales:view",
  async handler(actor, input) {
    await assertStoreAccess(actor, input.storeId);
    return runInTenantContext(actor, (tx) => listSalesPageInTx(tx, actor, input));
  },
});

export const getSalesSummary = defineCapability<SalesFilterInput, SalesSummaryDto>({
  name: "getSalesSummary",
  kind: "read",
  description:
    "Totals over every one of a store's sales that match the same filters as listSales (no page limit): how many, revenue after refunds, refunds, discounts, profit and units. Cancelled sales are counted but add nothing. With a category, the figures still cover the whole of each matching bill, not only that category's items (getDashboard has sales by category). Money is decimal text in rupees.",
  input: z.object(filterShape),
  requiredPermission: "sales:view",
  async handler(actor, input) {
    await assertStoreAccess(actor, input.storeId);
    // A big shop's year can take longer than the usual 5 seconds to add up.
    return runInTenantContext(actor, (tx) => getSalesSummaryInTx(tx, actor, input), {
      timeout: 30_000,
    });
  },
});
