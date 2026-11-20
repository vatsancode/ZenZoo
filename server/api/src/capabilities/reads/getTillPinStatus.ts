import { runInTenantContext } from "../../shared/tenantContext";
import { defineCapability } from "../capability";
import type { TillPinStatusDto } from "../actions/setTillPin";

/**
 * Whether the till PIN has been set, and when it last changed - never the PIN or its hash. Not
 * offered to agents over MCP (no description), since it is a security setting.
 */
export const getTillPinStatus = defineCapability<void, TillPinStatusDto>({
  name: "getTillPinStatus",
  kind: "read",
  requiredPermission: "settings:view",
  async handler(actor) {
    return runInTenantContext(actor, async (tx) => {
      const membership = await tx.tenant_memberships.findFirst({
        where: { tenant_id: actor.tenantId, user_id: actor.userId, status: "active" },
        select: { pin_hash: true, pin_set_at: true },
      });
      return {
        isSet: membership?.pin_hash != null,
        changedAt: membership?.pin_set_at?.toISOString() ?? null,
      };
    });
  },
});
