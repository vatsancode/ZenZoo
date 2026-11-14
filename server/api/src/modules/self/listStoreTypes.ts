import { runInTenantContext } from "../../shared/tenantContext";
import type { CapabilityActor } from "@zenzoo/types";

export interface StoreTypeDto {
  code: string;
  name: string;
}

/**
 * The kinds of store a new store can be. Not a capability: the list is the same for every shop
 * and holds nothing private, so it only needs a signed-in person. Retired kinds are left out.
 */
export async function listStoreTypes(actor: CapabilityActor): Promise<StoreTypeDto[]> {
  return runInTenantContext(actor, async (tx) => {
    const rows = await tx.store_types.findMany({
      where: { status: "active" },
      orderBy: [{ sort_order: "asc" }, { name: "asc" }],
      select: { code: true, name: true },
    });
    return rows;
  });
}
