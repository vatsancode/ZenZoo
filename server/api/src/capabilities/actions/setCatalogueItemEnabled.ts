import { UserFacingError } from "../../shared/errors";
import { defineCapability } from "../capability";
import { runInTenantContext } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";

export interface SetCatalogueItemEnabledInput {
  id: string;
  enabled: boolean;
}

/**
 * Switches a catalogue item on or off for sale. Off keeps it in the catalogue (greyed, so it can
 * be switched back on) and hides it from every till and online order; the product itself in
 * inventory is untouched - its status, stock and variants stay as they were. Setting a state it
 * already has is harmless, so a retry after a lost reply is safe.
 */
export const setCatalogueItemEnabled = defineCapability<SetCatalogueItemEnabledInput, { id: string; enabled: boolean }>({
  name: "setCatalogueItemEnabled",
  kind: "action",
  requiredPermission: "catalogue:edit",
  async handler(actor, input) {
    return runInTenantContext(actor, async (tx) => {
      const existing = await tx.sellables.findFirst({
        where: { id: input.id, tenant_id: actor.tenantId, is_sellable: true },
        select: { store_id: true },
      });
      if (!existing) throw new UserFacingError("That item isn't in the catalogue.");
      await assertStoreAccess(actor, existing.store_id);

      await tx.sellables.update({
        where: { id: input.id },
        data: { catalogue_enabled: input.enabled },
      });
      return { id: input.id, enabled: input.enabled };
    });
  },
});
