import { Prisma } from "@prisma/client";
import { UserFacingError } from "../../shared/errors";
import { assertFits, cleanName } from "../../shared/names";
import { assertStoreAccess } from "../../shared/storeAccess";
import { runInTenantContext } from "../../shared/tenantContext";
import { defineCapability } from "../capability";
import {
  generatePairingCode,
  hashPairingCode,
  PAIRING_CODE_TTL_MINUTES,
} from "../posDevices/pairingCode";

export interface CreatePosDeviceInput {
  storeId: string;
  name: string;
  /** Left out: a till. */
  type?: "till" | "kitchen" | "table";
}

export interface CreatedPosDeviceDto {
  id: string;
  storeId: string;
  name: string;
  type: "till" | "kitchen" | "table";
  status: "pending";
  /** Shown once, here only. Only a fingerprint of it is saved, so it can't be read back later. */
  pairingCode: string;
  codeExpiresAt: string;
}

const NAME_TAKEN = "This store already has a device with that name.";

/**
 * Adds a till or tablet to a store. It starts "pending" with a one-time pairing code that is typed
 * on the device within a few minutes; using the code makes it active. A switched-off device
 * doesn't block its name from being used again.
 */
export const createPosDevice = defineCapability<CreatePosDeviceInput, CreatedPosDeviceDto>({
  name: "createPosDevice",
  kind: "action",
  requiredPermission: "settings:edit",
  async handler(actor, input) {
    const name = cleanName(input.name ?? "");
    if (!name) throw new UserFacingError("Enter a name for the device.");
    assertFits(name, 100, "The device name");
    const type = input.type ?? "till";
    if (type !== "till" && type !== "kitchen" && type !== "table") {
      throw new UserFacingError("Choose a till, a table orders tablet or a kitchen screen.");
    }
    await assertStoreAccess(actor, input.storeId);

    // The code is random, so two devices getting the same one at once is possible but very rare;
    // the unique index catches it and we simply draw another.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const code = generatePairingCode();
      const expiresAt = new Date(Date.now() + PAIRING_CODE_TTL_MINUTES * 60 * 1000);
      try {
        return await runInTenantContext(actor, async (tx) => {
          const clash = await tx.pos_devices.findFirst({
            where: {
              tenant_id: actor.tenantId,
              store_id: input.storeId,
              status: { not: "revoked" },
              name: { equals: name, mode: "insensitive" },
            },
            select: { id: true },
          });
          if (clash) throw new UserFacingError(NAME_TAKEN);

          const membership = await tx.tenant_memberships.findFirst({
            where: { tenant_id: actor.tenantId, user_id: actor.userId, status: "active" },
            select: { id: true },
          });
          if (!membership) throw new UserFacingError("No active membership for this tenant.");

          const device = await tx.pos_devices.create({
            data: {
              tenant_id: actor.tenantId,
              store_id: input.storeId,
              name,
              device_type: type,
              status: "pending",
              code_hash: hashPairingCode(code),
              code_expires_at: expiresAt,
              created_by_membership_id: membership.id,
            },
            select: { id: true },
          });

          return {
            id: device.id,
            storeId: input.storeId,
            name,
            type,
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
