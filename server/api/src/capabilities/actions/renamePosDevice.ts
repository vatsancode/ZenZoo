import { Prisma } from "@prisma/client";
import { UserFacingError } from "../../shared/errors";
import { assertFits, cleanName } from "../../shared/names";
import { assertStoreAccess } from "../../shared/storeAccess";
import { runInTenantContext } from "../../shared/tenantContext";
import { defineCapability } from "../capability";

export interface RenamePosDeviceInput {
  deviceId: string;
  name: string;
}

export interface RenamedPosDeviceDto {
  id: string;
  name: string;
}

/**
 * Changes a device's name, e.g. "Counter 1" to "Front desk". Works on a device in any state; the
 * tablet itself isn't affected, since it is known by its id, not its name. The name must still be
 * different from the other live devices in the same store.
 */
export const renamePosDevice = defineCapability<RenamePosDeviceInput, RenamedPosDeviceDto>({
  name: "renamePosDevice",
  kind: "action",
  requiredPermission: "settings:edit",
  async handler(actor, input) {
    const name = cleanName(input.name ?? "");
    if (!name) throw new UserFacingError("Enter a name for the device.");
    assertFits(name, 100, "The device name");

    const device = await runInTenantContext(actor, (tx) =>
      tx.pos_devices.findFirst({
        where: { tenant_id: actor.tenantId, id: input.deviceId },
        select: { store_id: true },
      }),
    );
    if (!device) throw new UserFacingError("That device doesn't exist.");
    await assertStoreAccess(actor, device.store_id, { allowInactive: true });

    try {
      return await runInTenantContext(actor, async (tx) => {
        const clash = await tx.pos_devices.findFirst({
          where: {
            tenant_id: actor.tenantId,
            store_id: device.store_id,
            id: { not: input.deviceId },
            status: { not: "revoked" },
            name: { equals: name, mode: "insensitive" },
          },
          select: { id: true },
        });
        if (clash) throw new UserFacingError("This store already has a device with that name.");

        await tx.pos_devices.update({
          where: { tenant_id_id: { tenant_id: actor.tenantId, id: input.deviceId } },
          data: { name, updated_at: new Date() },
        });
        return { id: input.deviceId, name };
      });
    } catch (error) {
      // pos_devices_store_name_unique - two devices given the same name at the same moment
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new UserFacingError("This store already has a device with that name.");
      }
      throw error;
    }
  },
});
