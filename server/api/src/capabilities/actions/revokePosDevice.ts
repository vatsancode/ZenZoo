import { UserFacingError } from "../../shared/errors";
import { assertStoreAccess } from "../../shared/storeAccess";
import { runInTenantContext } from "../../shared/tenantContext";
import { defineCapability } from "../capability";

export interface RevokePosDeviceInput {
  deviceId: string;
}

export interface RevokedPosDeviceDto {
  id: string;
  status: "revoked";
  revokedAt: string;
}

/**
 * Switches a till or tablet off for good - for a lost, stolen or retired device. It stops working
 * straight away: its pairing code (if it was still waiting) and all of its sign-in keys are
 * cancelled. The record stays, so there is a history of the device. A switched-off device doesn't
 * come back by itself; rePairPosDevice makes it pending again with a fresh code, and new keys are
 * only issued when that code is used.
 */
export const revokePosDevice = defineCapability<RevokePosDeviceInput, RevokedPosDeviceDto>({
  name: "revokePosDevice",
  kind: "action",
  requiredPermission: "settings:edit",
  async handler(actor, input) {
    const device = await runInTenantContext(actor, (tx) =>
      tx.pos_devices.findFirst({
        where: { tenant_id: actor.tenantId, id: input.deviceId },
        select: { store_id: true, status: true },
      }),
    );
    if (!device) throw new UserFacingError("That device doesn't exist.");
    // Someone limited to other stores can't switch this one off. A store that is itself turned
    // off is still fine - a device there may need cancelling.
    await assertStoreAccess(actor, device.store_id, { allowInactive: true });

    return runInTenantContext(actor, async (tx) => {
      const now = new Date();
      // Only a device that isn't already revoked is changed, so two people tapping at once
      // can't overwrite the first revoke time. The code is cleared too: the database requires
      // a code only while a device is pending.
      const { count } = await tx.pos_devices.updateMany({
        where: { id: input.deviceId, tenant_id: actor.tenantId, status: { not: "revoked" } },
        data: {
          status: "revoked",
          revoked_at: now,
          code_hash: null,
          code_expires_at: null,
          updated_at: now,
        },
      });
      if (count === 0) throw new UserFacingError("That device is already switched off.");

      await tx.pos_device_tokens.updateMany({
        where: { tenant_id: actor.tenantId, device_id: input.deviceId, revoked_at: null },
        data: { revoked_at: now },
      });

      return { id: input.deviceId, status: "revoked" as const, revokedAt: now.toISOString() };
    });
  },
});
