import { Prisma } from "@prisma/client";
import { z } from "zod";
import { defineCapability } from "../capability";
import { runInTenantContext, type TenantTx } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { UserFacingError } from "../../shared/errors";

export interface PurchasesSummaryInput {
  storeId: string;
  /** Only this vendor's purchases. */
  supplierId?: string;
  /** Only the lines for this variant: amounts and quantity are that variant's share. */
  variantId?: string;
}

export interface PurchasesSummaryDto {
  /** Purchases bought (ordered or received; drafts and cancelled ones don't count). */
  purchases: number;
  /** Rupees as decimal text: whole purchase totals, or this variant's line totals. */
  spent: string;
  /** Units of the variant bought; null without variantId. */
  quantity: string | null;
  /** Newest purchase date, YYYY-MM-DD, or null when nothing was bought. */
  lastDate: string | null;
  lastSupplierName: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The totals behind the vendor page and a product's purchase history. */
export async function purchasesSummaryInTx(
  tx: TenantTx,
  tenantId: string,
  input: PurchasesSummaryInput,
): Promise<PurchasesSummaryDto> {
  for (const [name, id] of [
    ["supplierId", input.supplierId],
    ["variantId", input.variantId],
  ] as const) {
    if (id !== undefined && !UUID.test(id))
      throw new UserFacingError(`"${name}" isn't a valid id.`);
  }
  const vendor = input.supplierId
    ? Prisma.sql`AND p.supplier_id = ${input.supplierId}::uuid`
    : Prisma.empty;
  const bought = Prisma.sql`p.tenant_id = ${tenantId}::uuid AND p.store_id = ${input.storeId}::uuid
    AND p.status IN ('ordered', 'received') ${vendor}`;

  const [row] = input.variantId
    ? await tx.$queryRaw<{ n: number; spent: Prisma.Decimal | null; qty: Prisma.Decimal | null }[]>(
        Prisma.sql`SELECT count(DISTINCT p.id)::int n, sum(i.line_total) spent, sum(i.quantity) qty
          FROM purchases p
          JOIN purchase_items i ON i.purchase_id = p.id AND i.tenant_id = p.tenant_id
         WHERE ${bought} AND i.variant_id = ${input.variantId}::uuid`,
      )
    : await tx.$queryRaw<{ n: number; spent: Prisma.Decimal | null; qty: null }[]>(
        Prisma.sql`SELECT count(*)::int n, sum(p.total_amount) spent, NULL qty
          FROM purchases p WHERE ${bought}`,
      );

  const latest = await tx.purchases.findFirst({
    where: {
      tenant_id: tenantId,
      store_id: input.storeId,
      status: { in: ["ordered", "received"] },
      ...(input.supplierId ? { supplier_id: input.supplierId } : {}),
      ...(input.variantId ? { purchase_items: { some: { variant_id: input.variantId } } } : {}),
    },
    orderBy: [{ purchase_date: "desc" }, { created_at: "desc" }, { id: "desc" }],
    select: { purchase_date: true, suppliers: { select: { name: true } } },
  });

  return {
    purchases: row?.n ?? 0,
    spent: (row?.spent ?? new Prisma.Decimal(0)).toString(),
    quantity: input.variantId ? (row?.qty ?? new Prisma.Decimal(0)).toString() : null,
    lastDate: latest ? latest.purchase_date.toISOString().slice(0, 10) : null,
    lastSupplierName: latest?.suppliers.name ?? null,
  };
}

export const getPurchasesSummary = defineCapability<PurchasesSummaryInput, PurchasesSummaryDto>({
  name: "getPurchasesSummary",
  kind: "read",
  description:
    "Totals of what one store has bought: how many purchases, the amount spent, and the newest purchase date and its vendor. Only ordered and received purchases count (drafts and cancelled ones don't). Give supplierId for one vendor, or variantId for one product variant, where spent and quantity are that variant's lines only. Get storeId from listStores. Money is decimal text in rupees.",
  input: z.object({
    storeId: z.string().describe("The store's id, from listStores."),
    supplierId: z.string().optional().describe("Only this vendor's purchases (a supplier id)."),
    variantId: z.string().optional().describe("Only this variant's purchase lines."),
  }),
  requiredPermission: "purchases:view",
  async handler(actor, input) {
    await assertStoreAccess(actor, input.storeId);
    return runInTenantContext(actor, (tx) => purchasesSummaryInTx(tx, actor.tenantId, input));
  },
});
