import { UserFacingError } from "../../shared/errors";
import { assertStoreAccess } from "../../shared/storeAccess";
import { runInTenantContext } from "../../shared/tenantContext";
import { defineCapability } from "../capability";
import { kitchenChanged } from "../kitchen/changes";

export interface SetStoreKitchenInput {
  storeId: string;
  enabled: boolean;
}

/**
 * Lets a store's tills send orders to a kitchen screen, or stops it. Orders already sent can still
 * be finished after it is switched off.
 */
export const setStoreKitchen = defineCapability<SetStoreKitchenInput, SetStoreKitchenInput>({
  name: "setStoreKitchen",
  kind: "action",
  requiredPermission: "settings:edit",
  async handler(actor, input) {
    if (typeof input.enabled !== "boolean") {
      throw new UserFacingError("Choose whether kitchen orders are on or off.");
    }
    await assertStoreAccess(actor, input.storeId, { allowInactive: true });
    await runInTenantContext(actor, (tx) =>
      tx.stores.updateMany({
        where: { id: input.storeId, tenant_id: actor.tenantId },
        data: { kitchen_enabled: input.enabled },
      }),
    );
    kitchenChanged({ tenantId: actor.tenantId, storeId: input.storeId });
    return { storeId: input.storeId, enabled: input.enabled };
  },
});
