import { UserFacingError } from "../../shared/errors";
import { defineCapability } from "../capability";
import { runInTenantContext } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { ACCOUNT_SELECT, toAccountDto, type AccountDto } from "../accounts/dto";

export interface SetAccountStatusInput {
  id: string;
  disabled: boolean;
}

export const setAccountStatus = defineCapability<SetAccountStatusInput, AccountDto>({
  name: "setAccountStatus",
  kind: "action",
  requiredPermission: "accounts:edit",
  async handler(actor, input) {
    return runInTenantContext(actor, async (tx) => {
      const existing = await tx.payment_accounts.findFirst({
        where: { id: input.id, tenant_id: actor.tenantId },
        select: { store_id: true },
      });
      if (!existing) throw new UserFacingError("That account doesn't exist.");
      if (existing.store_id) await assertStoreAccess(actor, existing.store_id);

      if (input.disabled) {
        // A store keeps at least one account of its own; a business-wide account has no store to keep.
        if (existing.store_id) {
          const othersActive = await tx.payment_accounts.count({
            where: {
              id: { not: input.id },
              tenant_id: actor.tenantId,
              store_id: existing.store_id,
              status: "active",
            },
          });
          if (othersActive === 0) throw new UserFacingError("At least one account has to stay on.");
        }

        // A method's money lands in its account, so the account can't be switched off under it.
        const inUse = await tx.payment_methods.findFirst({
          where: { tenant_id: actor.tenantId, payment_account_id: input.id, status: "active" },
          select: { name: true },
        });
        if (inUse) {
          throw new UserFacingError(
            `${inUse.name} puts its money into this account. Link it to another account first.`,
          );
        }
      }

      const updated = await tx.payment_accounts.update({
        where: { id: input.id },
        data: { status: input.disabled ? "disabled" : "active" },
        select: ACCOUNT_SELECT,
      });
      return toAccountDto(updated);
    });
  },
});
