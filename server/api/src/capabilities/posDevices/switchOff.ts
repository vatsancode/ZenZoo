import type { TenantTx } from "../../shared/tenantContext";

/**
 * Switches a tablet off and cancels its pairing code and sign-in keys. Returns when, or null if it
 * was off already. Used by Admin (revokePosDevice) and by a tablet that disconnects itself.
 */
export async function switchOffPosDevice(
  tx: TenantTx,
  tenantId: string,
  deviceId: string,
): Promise<Date | null> {
  const now = new Date();
  // Only a device that isn't already revoked is changed, so two people tapping at once can't
  // overwrite the first revoke time. The code is cleared too: the database requires a code only
  // while a device is pending.
  const { count } = await tx.pos_devices.updateMany({
    where: { id: deviceId, tenant_id: tenantId, status: { not: "revoked" } },
    data: {
      status: "revoked",
      revoked_at: now,
      code_hash: null,
      code_expires_at: null,
      updated_at: now,
    },
  });
  if (count === 0) return null;

  await tx.pos_device_tokens.updateMany({
    where: { tenant_id: tenantId, device_id: deviceId, revoked_at: null },
    data: { revoked_at: now },
  });
  return now;
}
