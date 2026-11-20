import { UserFacingError } from "../../shared/errors";
import { hashPassword, verifyPassword } from "../../shared/password";
import { runInTenantContext } from "../../shared/tenantContext";
import { defineCapability } from "../capability";

/** How many digits a till PIN has. The admin dialog and the POS pad use the same number. */
export const TILL_PIN_LENGTH = 4;

export interface SetTillPinInput {
  pin: string;
  /** Needed only when a PIN is already set; the first PIN needs no password. */
  password?: string;
}

export interface TillPinStatusDto {
  isSet: boolean;
  changedAt: string | null;
}

/**
 * Sets the till PIN - the PIN a person types on a paired till to sign in and sell - on the
 * caller's own membership. Only a salted hash is saved, so the PIN can be changed but never read
 * back. Setting it the first time needs nothing extra; changing an existing one also needs the
 * caller's account password, so a borrowed or stolen browser session can't take over every till.
 * The old PIN stops working the moment the new one is saved.
 */
export const setTillPin = defineCapability<SetTillPinInput, TillPinStatusDto>({
  name: "setTillPin",
  kind: "action",
  requiredPermission: "settings:edit",
  async handler(actor, input) {
    const pin = typeof input.pin === "string" ? input.pin.trim() : "";
    if (!new RegExp(`^\\d{${TILL_PIN_LENGTH}}$`).test(pin)) {
      throw new UserFacingError(`The PIN must be ${TILL_PIN_LENGTH} digits.`);
    }

    return runInTenantContext(actor, async (tx) => {
      const membership = await tx.tenant_memberships.findFirst({
        where: { tenant_id: actor.tenantId, user_id: actor.userId, status: "active" },
        select: { id: true, pin_hash: true },
      });
      if (!membership) throw new UserFacingError("No active membership for this tenant.");

      if (membership.pin_hash !== null) {
        if (typeof input.password !== "string" || !input.password) throw new UserFacingError("Enter your account password.");
        const user = await tx.users.findFirst({
          where: { id: actor.userId },
          select: { password_hash: true },
        });
        if (!user || !(await verifyPassword(input.password, user.password_hash))) {
          throw new UserFacingError("That password isn't right.");
        }
      }

      const now = new Date();
      await tx.tenant_memberships.update({
        where: { tenant_id_id: { tenant_id: actor.tenantId, id: membership.id } },
        data: { pin_hash: await hashPassword(pin), pin_set_at: now, updated_at: now },
      });
      return { isSet: true, changedAt: now.toISOString() };
    });
  },
});
