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

export interface RegeneratePairingCodeInput {
  deviceId: string;
}

export interface RegeneratedPairingCodeDto {
  id: string;
  name: string;
  /** Shown once, here only. Only a fingerprint of it is saved. */
  pairingCode: string;
  codeExpiresAt: string;
}

/**
 * Gives a device that is still waiting to be paired a fresh one-time code, for when the first one
 * ran out or got lost. The old code stops working at once. Only for a pending device: an active
 * one is already paired, and a switched-off one needs "pair again" instead.
 */
export const regeneratePairingCode = defineCapability<
  RegeneratePairingCodeInput,
  RegeneratedPairingCodeDto
>({
  name: "regeneratePairingCode",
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
      throw new UserFacingError("This device is already paired, so it doesn't need a code.");
    }
    if (device.status === "revoked") {
      throw new UserFacingError("This device is switched off. Use pair again to bring it back.");
    }
    await assertStoreAccess(actor, device.store_id);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const code = generatePairingCode();
      const expiresAt = new Date(Date.now() + PAIRING_CODE_TTL_MINUTES * 60 * 1000);
      try {
        return await runInTenantContext(actor, async (tx) => {
          // Only a still-pending device is changed, so a device paired a moment ago isn't touched.
          const { count } = await tx.pos_devices.updateMany({
            where: { id: input.deviceId, tenant_id: actor.tenantId, status: "pending" },
            data: {
              code_hash: hashPairingCode(code),
              code_expires_at: expiresAt,
              updated_at: new Date(),
            },
          });
          if (count === 0) throw new UserFacingError("This device is no longer waiting to be paired.");

          return {
            id: input.deviceId,
            name: device.name,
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
