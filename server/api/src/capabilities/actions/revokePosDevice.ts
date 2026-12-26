import { UserFacingError } from "../../shared/errors";
import { assertStoreAccess } from "../../shared/storeAccess";
import { runInTenantContext } from "../../shared/tenantContext";
import { defineCapability } from "../capability";
import { switchOffPosDevice } from "../posDevices/switchOff";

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
      const at = await switchOffPosDevice(tx, actor.tenantId, input.deviceId);
      if (!at) throw new UserFacingError("That device is already switched off.");
      return { id: input.deviceId, status: "revoked" as const, revokedAt: at.toISOString() };
    });
  },
});
