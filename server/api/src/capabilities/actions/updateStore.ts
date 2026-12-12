import { type StoreDetails } from "@zenzoo/pricing";
import { UserFacingError } from "../../shared/errors";
import { defineCapability } from "../capability";
import { runInTenantContext } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { assertFits, cleanName } from "../../shared/names";
import { cleanedStoreDetails, detailsColumns, type StoreDetailsInput } from "../stores/storeDetails";

export interface UpdateStoreInput extends StoreDetailsInput {
  storeId: string;
  name: string;
}

export interface UpdatedStoreDto {
  id: string;
  name: string;
  details: StoreDetails;
}

/**
 * Changes the name, address, phone and email. The code stays as it was, because it is printed on
 * receipts already issued, and the type stays as it was, because it decides which modules the
 * store gets. The address is needed every time, so a store made before addresses existed gets one
 * the next time it is edited. A turned-off store can still be edited.
 */
export const updateStore = defineCapability<UpdateStoreInput, UpdatedStoreDto>({
  name: "updateStore",
  kind: "action",
  requiredPermission: "settings:edit",
  async handler(actor, input) {
    await assertStoreAccess(actor, input.storeId, { allowInactive: true });

    const name = cleanName(input.name ?? "");
    if (!name) throw new UserFacingError("Enter a name for the store.");
    assertFits(name, 200, "The store name");
    const details = cleanedStoreDetails(input);

    return runInTenantContext(actor, async (tx) => {
      const clash = await tx.stores.findFirst({
        where: {
          tenant_id: actor.tenantId,
          id: { not: input.storeId },
          name: { equals: name, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (clash) throw new UserFacingError("You already have a store with that name.");

      const { count } = await tx.stores.updateMany({
        where: { id: input.storeId, tenant_id: actor.tenantId },
        data: { name, ...detailsColumns(details) },
      });
      if (count === 0) throw new UserFacingError("That store doesn't exist.");
      return { id: input.storeId, name, details };
    });
  },
});
