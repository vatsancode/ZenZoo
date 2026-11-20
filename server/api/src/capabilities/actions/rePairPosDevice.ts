import { Prisma } from "@prisma/client";
import { UserFacingError } from "../../shared/errors";
import { assertStoreAccess } from "../../shared/storeAccess";
import { runInTenantContext } from "../../shared/tenantContext";
import { defineCapability } from "../capability";
import {
  generatePairingCode,
  hashPairingCode,
  PAIRING_CODE_TTL_MINUTES,
} from "../posDevices/pairingCode";

export interface RePairPosDeviceInput {
  deviceId: string;
}

export interface RePairedPosDeviceDto {
  id: string;
  storeId: string;
  name: string;
  status: "pending";
  /** Shown once, here only. Only a fingerprint of it is saved. */
  pairingCode: string;
  codeExpiresAt: string;
}

/**
 * Brings a switched-off device back: it becomes "pending" again, keeps its name and place in the
 * store, and gets a fresh one-time pairing code to type on the tablet. Its old sign-in keys stay
 * cancelled - new ones are only issued when the new code is used. Only for a switched-off device;
 * an active one has to be switched off first, and a pending one only needs a new code. The times
 * it was last paired and switched off are cleared, because the database only allows them on the
 * states they belong to.
 */
export const rePairPosDevice = defineCapability<RePairPosDeviceInput, RePairedPosDeviceDto>({
  name: "rePairPosDevice",
  kind: "action",
  requiredPermission: "settings:edit",
  async handler(actor, input) {
    const device = await runInTenantContext(actor, (tx) =>
      tx.pos_devices.findFirst({
        where: { tenant_id: actor.tenantId, id: input.deviceId },
        select: { store_id: true, name: true, status: true },
      }),
    );
    if (!device) throw new UserFacingError("That device doesn't exist.");
    if (device.status === "active") {
      throw new UserFacingError("This device is still in use. Switch it off first to pair it again.");
    }
    if (device.status === "pending") {
      throw new UserFacingError("This device is already waiting to be paired. Get a new code instead.");
    }
    // A store that is turned off can't take a tablet back into use.
    await assertStoreAccess(actor, device.store_id);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const code = generatePairingCode();
      const expiresAt = new Date(Date.now() + PAIRING_CODE_TTL_MINUTES * 60 * 1000);
      try {
        return await runInTenantContext(actor, async (tx) => {
          // Its name may have been taken by a newer device while it was switched off.
          const clash = await tx.pos_devices.findFirst({
            where: {
              tenant_id: actor.tenantId,
              store_id: device.store_id,
              id: { not: input.deviceId },
              status: { not: "revoked" },
              name: { equals: device.name, mode: "insensitive" },
            },
            select: { id: true },
          });
          if (clash) {
            throw new UserFacingError("This store already has a device with that name.");
          }

          // Only a still-revoked device is changed, so two people tapping at once can't both win.
          const { count } = await tx.pos_devices.updateMany({
            where: { id: input.deviceId, tenant_id: actor.tenantId, status: "revoked" },
            data: {
              status: "pending",
              revoked_at: null,
              paired_at: null,
              last_seen_at: null,
              code_hash: hashPairingCode(code),
              code_expires_at: expiresAt,
              updated_at: new Date(),
            },
          });
          if (count === 0) throw new UserFacingError("This device is no longer switched off.");

          return {
            id: input.deviceId,
            storeId: device.store_id,
            name: device.name,
            status: "pending" as const,
            pairingCode: code,
            codeExpiresAt: expiresAt.toISOString(),
          };
        });
      } catch (error) {
        const codeCollision =
          error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
        if (!codeCollision) throw error;
      }
    }
    throw new UserFacingError("Couldn't make a pairing code. Please try again.");
  },
});
