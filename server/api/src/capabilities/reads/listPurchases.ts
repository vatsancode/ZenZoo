import type { CapabilityActor } from "@zenzoo/types";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { defineCapability } from "../capability";
import { runInTenantContext, type TenantTx } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { UserFacingError } from "../../shared/errors";
import { PURCHASE_SELECT, toPurchaseDto, type PurchaseDto } from "../purchases/dto";

export const MAX_PURCHASE_PAGE_SIZE = 50;

export interface ListPurchasesInput {
  storeId: string;
  /** Invoice number, vendor name or status, such as "partially received". */
  q?: string;
  /** Only this vendor's purchases. */
  supplierId?: string;
  /** Only purchases with a line for this variant. */
  variantId?: string;
  /** Only purchases actually bought: ordered or received, not drafts or cancelled ones. */
  boughtOnly?: boolean;
  /** 1 for the first page. */
  page?: number;
  /** Purchases per page, 1 to 50. Default 10. */
  pageSize?: number;
}

export interface PurchasesPageDto {
  items: PurchaseDto[];
  /** How many purchases match, across every page. */
  total: number;
  /** The page sent: asking past the last page gets the last one. */
  page: number;
  pageSize: number;
}

/** Newest purchase date first; ties by when it was entered, then id, so pages never overlap. */
const PURCHASES_ORDER = [
  { purchase_date: "desc" as const },
  { created_at: "desc" as const },
  { id: "desc" as const },
];

// The words each stored status is shown as. "Partially received" is a received purchase with
// something still to come, worked out below.
const STATUS_WORDS: Record<string, string> = {
  draft: "draft",
  ordered: "ordered",
  received: "received",
  cancelled: "cancelled",
};
const PARTLY = "partially received";

function wholeNumber(value: unknown, name: string, fallback: number): number {
  if (value === undefined || value === null || value === "") return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1)
    throw new UserFacingError(`"${name}" must be a whole number from 1.`);
  return n;
}

/** Received purchases at the store with at least one line still waiting for stock. */
async function partlyReceivedIds(tx: TenantTx, tenantId: string, storeId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT p.id
      FROM purchases p
      JOIN purchase_items i ON i.purchase_id = p.id AND i.tenant_id = p.tenant_id
      LEFT JOIN (
        SELECT purchase_item_id, sum(received_quantity) AS got
          FROM inventory_batches
         WHERE tenant_id = ${tenantId}::uuid AND purchase_item_id IS NOT NULL
         GROUP BY purchase_item_id
      ) b ON b.purchase_item_id = i.id
     WHERE p.tenant_id = ${tenantId}::uuid AND p.store_id = ${storeId}::uuid AND p.status = 'received'
     GROUP BY p.id
    HAVING bool_or(i.quantity > coalesce(b.got, 0))`);
  return rows.map((row) => row.id);
}

/** Checks the filter and returns the Prisma `where` for the purchases it means. */
export async function purchasesWhere(
  tx: TenantTx,
  tenantId: string,
  input: ListPurchasesInput,
): Promise<Prisma.purchasesWhereInput> {
  const q = (input.q ?? "").trim();
  const words = q.toLowerCase();
  // Prisma passes % and _ through to LIKE as wildcards, so they are escaped to mean themselves.
  const has = { contains: q.replace(/[\\%_]/g, (c) => `\\${c}`), mode: "insensitive" as const };
  const statuses = Object.keys(STATUS_WORDS).filter((status) =>
    STATUS_WORDS[status]!.includes(words),
  );
  const partly = PARTLY.includes(words) ? await partlyReceivedIds(tx, tenantId, input.storeId) : [];

  return {
    tenant_id: tenantId,
    store_id: input.storeId,
    ...(input.supplierId ? { supplier_id: input.supplierId } : {}),
    ...(input.boughtOnly ? { status: { in: ["ordered", "received"] } } : {}),
    ...(input.variantId ? { purchase_items: { some: { variant_id: input.variantId } } } : {}),
    ...(q
      ? {
          OR: [
            { reference_number: has },
            { suppliers: { name: has } },
            ...(statuses.length ? [{ status: { in: statuses } }] : []),
            ...(partly.length ? [{ id: { in: partly } }] : []),
          ],
        }
      : {}),
  };
}

/** One page of purchases, against an open transaction (so it can be tested without committing). */
export async function listPurchasesPageInTx(
  tx: TenantTx,
  actor: CapabilityActor,
  input: ListPurchasesInput,
): Promise<PurchasesPageDto> {
  const pageSize = wholeNumber(input.pageSize, "pageSize", 10);
  if (pageSize > MAX_PURCHASE_PAGE_SIZE)
    throw new UserFacingError(`"pageSize" can be at most ${MAX_PURCHASE_PAGE_SIZE}.`);
  const asked = wholeNumber(input.page, "page", 1);
  const where = await purchasesWhere(tx, actor.tenantId, input);
  const total = await tx.purchases.count({ where });
  const page = Math.min(asked, Math.max(1, Math.ceil(total / pageSize)));
  const rows =
    total === 0
      ? []
      : await tx.purchases.findMany({
          where,
          orderBy: PURCHASES_ORDER,
          skip: (page - 1) * pageSize,
          take: pageSize,
          select: PURCHASE_SELECT,
        });
  return { items: rows.map(toPurchaseDto), total, page, pageSize };
}

export const listPurchases = defineCapability<ListPurchasesInput, PurchasesPageDto>({
  name: "listPurchases",
  kind: "read",
  description:
    "List the stock purchases made at one store, newest purchase date first, one page at a time (pageSize up to 50; total says how many match, so ask for the next page while there are more). Each has its supplierId and supplierName, reference (invoice) number, purchase date, status (draft, ordered, received or cancelled), whether it was fully received, its subtotal, discount, tax, adjustment and total, how much has been paid (paidAmount), is still owed (owedAmount) and its paymentStatus (pending, partly_paid or paid; null for drafts and cancelled ones), and its items (variant, quantity, unit cost, line total and how much has arrived). Narrow it with q (invoice number, vendor name or a status such as partially received), supplierId or variantId. Get storeId from listStores. Money amounts are decimal text in rupees.",
  input: z.object({
    storeId: z.string().describe("The store's id, from listStores."),
    q: z
      .string()
      .optional()
      .describe("Invoice number, vendor name, or a status such as received or partially received."),
    supplierId: z.string().optional().describe("Only this vendor's purchases (a supplier id)."),
    variantId: z.string().optional().describe("Only purchases with a line for this variant."),
    boughtOnly: z
      .boolean()
      .optional()
      .describe("Only ordered and received purchases, leaving out drafts and cancelled ones."),
    page: z.number().int().min(1).optional().describe("1 for the first page."),
    pageSize: z
      .number()
      .int()
      .min(1)
      .max(MAX_PURCHASE_PAGE_SIZE)
      .optional()
      .describe("Purchases per page, up to 50. Default 10."),
  }),
  requiredPermission: "purchases:view",
  async handler(actor, input) {
    await assertStoreAccess(actor, input.storeId);
    return runInTenantContext(actor, (tx) => listPurchasesPageInTx(tx, actor, input));
  },
});
