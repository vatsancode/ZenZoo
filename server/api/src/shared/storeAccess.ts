import { UserFacingError } from "./errors";
import { runInTenantContext } from "./tenantContext";
import type { CapabilityActor } from "@zenzoo/types";

/** Its messages are plain sentences written for the person, so they are safe to show as they are. */
export class StoreAccessError extends UserFacingError {}

export interface StoreAccessOptions {
  /**
   * Let a store that has been turned off through. Only for managing the store itself (renaming
   * it, turning it back on); everything else - the till, stock, sales - stops while it is off.
   */
  allowInactive?: boolean;
}

/**
 * Confirms the actor may act within `storeId`, per membership_store_access's
 * own rule (docs/db-design.md): a membership with zero rows there has
 * access to every store in the tenant; one with rows is narrowed to exactly
 * those stores. Every store-scoped capability (categories, and whatever
 * follows it) calls this before touching the store's data - there is no
 * CapabilityActor.storeId, so this is re-checked per request rather than
 * trusted from a session once.
 */
export async function assertStoreAccess(
  actor: CapabilityActor,
  storeId: string,
  options: StoreAccessOptions = {},
): Promise<void> {
  await runInTenantContext(actor, async (tx) => {
    const store = await tx.stores.findFirst({
      where: { tenant_id: actor.tenantId, id: storeId },
      select: { id: true, status: true },
    });
    if (!store) throw new StoreAccessError("That store doesn't exist.");
    if (store.status !== "active" && !options.allowInactive) {
      throw new StoreAccessError("That store is turned off. Turn it back on in Settings to use it.");
    }

    const membership = await tx.tenant_memberships.findFirst({
      where: { tenant_id: actor.tenantId, user_id: actor.userId, status: "active" },
      select: { id: true },
    });
    if (!membership) throw new StoreAccessError("No active membership for this tenant.");

    const restrictionCount = await tx.membership_store_access.count({
      where: { tenant_id: actor.tenantId, membership_id: membership.id },
    });
    if (restrictionCount === 0) return;

    const allowed = await tx.membership_store_access.findFirst({
      where: { tenant_id: actor.tenantId, membership_id: membership.id, store_id: storeId },
      select: { id: true },
    });
    if (!allowed) throw new StoreAccessError("You don't have access to that store.");
  });
}
