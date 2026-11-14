import type { TenantTx } from "../../shared/tenantContext";

/**
 * The tenant's main store: its oldest one. There is no column for it - the first store a shop
 * opens is the one the others borrow from, so it stays the main one until the owner portal lets
 * an owner choose.
 */
export async function getMainStoreId(
  tx: TenantTx,
  tenantId: string,
): Promise<string | null> {
  const main = await tx.stores.findFirst({
    where: { tenant_id: tenantId },
    orderBy: [{ created_at: "asc" }, { id: "asc" }],
    select: { id: true },
  });
  return main?.id ?? null;
}
