import { UserFacingError } from "../../shared/errors";
import { defineCapability } from "../capability";
import { runInTenantContext } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { assertFits } from "../../shared/names";
import { usableByStore } from "../payments/scope";

export interface AddMoneyInInput {
  storeId: string;
  accountId: string;
  amount: number;
  date: string;
  reason: string;
}

/**
 * Records money put into an account that nothing else recorded, such as the owner adding cash.
 * The database moves the balance and writes the ledger row (trg_account_deposits_apply_balance).
 */
export const addMoneyIn = defineCapability<AddMoneyInInput, { id: string }>({
  name: "addMoneyIn",
  kind: "action",
  requiredPermission: "accounts:edit",
  async handler(actor, input) {
    await assertStoreAccess(actor, input.storeId);
    if (!(input.amount > 0)) throw new UserFacingError("Enter an amount more than zero.");
    const reason = input.reason?.trim() ?? "";
    if (!reason) throw new UserFacingError("Say where the money came from.");
    assertFits(reason, 500, "The reason");

    return runInTenantContext(actor, async (tx) => {
      const account = await tx.payment_accounts.findFirst({
        where: {
          id: input.accountId,
          tenant_id: actor.tenantId,
          status: "active",
          ...usableByStore(input.storeId),
        },
        select: { id: true },
      });
      if (!account) throw new UserFacingError("That account doesn't exist, or is switched off.");
      return tx.account_deposits.create({
        data: {
          tenant_id: actor.tenantId,
          store_id: input.storeId,
          account_id: input.accountId,
          amount: input.amount,
          deposit_date: new Date(input.date),
          reason,
          created_by: actor.userId,
        },
        select: { id: true },
      });
    });
  },
});
