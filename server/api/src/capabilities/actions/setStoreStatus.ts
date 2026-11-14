import { UserFacingError } from "../../shared/errors";
import { defineCapability } from "../capability";
import { runInTenantContext } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { getMainStoreId } from "../stores/mainStore";

export interface SetStoreStatusInput {
  storeId: string;
  /** "suspended" is what the screens call "disabled". */
  status: "active" | "suspended";
}

export interface StoreStatusDto {
  id: string;
  status: string;
}

/**
 * Turns a store off or back on. Off means it drops out of the switcher and the till and none of
 * its data can be used until it is turned back on - past sales and stock are kept. Archiving
 * (a permanent shutdown) is not offered here. The main store can't be turned off, because the
 * other stores borrow from it.
 */
export const setStoreStatus = defineCapability<SetStoreStatusInput, StoreStatusDto>({
  name: "setStoreStatus",
  kind: "action",
  requiredPermission: "settings:edit",
  async handler(actor, input) {
    if (input.status !== "active" && input.status !== "suspended") {
      throw new UserFacingError("Choose whether the store is on or off.");
    }
    await assertStoreAccess(actor, input.storeId, { allowInactive: true });

    return runInTenantContext(actor, async (tx) => {
      if (input.status === "suspended") {
        if ((await getMainStoreId(tx, actor.tenantId)) === input.storeId) {
          throw new UserFacingError("Your main store can't be disabled.");
        }
        const otherActive = await tx.stores.count({
          where: { tenant_id: actor.tenantId, id: { not: input.storeId }, status: "active" },
        });
        if (otherActive === 0) {
          throw new UserFacingError("You need at least one store turned on.");
        }
      }

      // Only the two reversible states are moved between; an archived store stays archived.
      const { count } = await tx.stores.updateMany({
        where: {
          id: input.storeId,
          tenant_id: actor.tenantId,
          status: { in: ["active", "suspended"] },
        },
        data: { status: input.status },
      });
      if (count === 0) throw new UserFacingError("That store doesn't exist.");
      return { id: input.storeId, status: input.status };
    });
  },
});
