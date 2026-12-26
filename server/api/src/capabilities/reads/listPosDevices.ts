import { assertStoreAccess } from "../../shared/storeAccess";
import { runInTenantContext } from "../../shared/tenantContext";
import { defineCapability } from "../capability";

export interface ListPosDevicesInput {
  /** Only this store's devices. Left out, every store the person can use. */
  storeId?: string;
  /** Left out, revoked devices are hidden. */
  includeRevoked?: boolean;
}

export interface PosDeviceDto {
  id: string;
  storeId: string;
  storeName: string;
  name: string;
  /** "till", "kitchen" or "table". */
  type: string;
  /** "pending" (waiting for its code), "active" (paired) or "revoked" (switched off). */
  status: string;
  /** Pending only: false once the code has run out and a new one is needed. */
  codeValid: boolean;
  codeExpiresAt: string | null;
  pairedAt: string | null;
  lastSeenAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

/**
 * The tills and tablets set up for the person's stores, newest first. The pairing code itself is
 * never returned - only whether a pending device's code can still be used. Not offered to agents
 * over MCP (no description), since pairing is a security setting.
 */
export const listPosDevices = defineCapability<ListPosDevicesInput, PosDeviceDto[]>({
  name: "listPosDevices",
  kind: "read",
  requiredPermission: "settings:view",
  async handler(actor, input) {
    if (input.storeId) await assertStoreAccess(actor, input.storeId, { allowInactive: true });

    return runInTenantContext(actor, async (tx) => {
      // A person limited to particular stores only sees those stores' devices.
      let allowedStoreIds: string[] | null = null;
      if (!input.storeId) {
        const membership = await tx.tenant_memberships.findFirst({
          where: { tenant_id: actor.tenantId, user_id: actor.userId, status: "active" },
          select: { id: true },
        });
        const limits = membership
          ? await tx.membership_store_access.findMany({
              where: { tenant_id: actor.tenantId, membership_id: membership.id },
              select: { store_id: true },
            })
          : [];
        if (limits.length > 0) allowedStoreIds = limits.map((row) => row.store_id);
      }

      const rows = await tx.pos_devices.findMany({
        where: {
          tenant_id: actor.tenantId,
          ...(input.storeId ? { store_id: input.storeId } : {}),
          ...(allowedStoreIds ? { store_id: { in: allowedStoreIds } } : {}),
          ...(input.includeRevoked ? {} : { status: { not: "revoked" } }),
        },
        orderBy: { created_at: "desc" },
        select: {
          id: true,
          store_id: true,
          name: true,
          device_type: true,
          status: true,
          code_expires_at: true,
          paired_at: true,
          last_seen_at: true,
          revoked_at: true,
          created_at: true,
          stores: { select: { name: true } },
        },
      });

      const now = Date.now();
      return rows.map((row) => ({
        id: row.id,
        storeId: row.store_id,
        storeName: row.stores.name,
        name: row.name,
        type: row.device_type,
        status: row.status,
        codeValid:
          row.status === "pending" &&
          row.code_expires_at !== null &&
          row.code_expires_at.getTime() > now,
        codeExpiresAt: row.code_expires_at?.toISOString() ?? null,
        pairedAt: row.paired_at?.toISOString() ?? null,
        lastSeenAt: row.last_seen_at?.toISOString() ?? null,
        revokedAt: row.revoked_at?.toISOString() ?? null,
        createdAt: row.created_at.toISOString(),
      }));
    });
  },
});
