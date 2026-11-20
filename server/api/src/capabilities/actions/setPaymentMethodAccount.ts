import { UserFacingError } from "../../shared/errors";
import { defineCapability } from "../capability";
import { runInTenantContext } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { assertAccountFitsMethod, toScope } from "../payments/scope";
import {
  PAYMENT_METHOD_SELECT,
  toPaymentMethodDto,
  type PaymentMethodDto,
} from "../paymentMethods/dto";

export interface SetPaymentMethodAccountInput {
  id: string;
  accountId: string;
}

/**
 * Changes the account a payment method's money lands in. Sales already made keep the account they
 * were saved with; only new payments use the new one. The customer-credit method has no account.
 */
export const setPaymentMethodAccount = defineCapability<
  SetPaymentMethodAccountInput,
  PaymentMethodDto
>({
  name: "setPaymentMethodAccount",
  kind: "action",
  requiredPermission: "settings:edit",
  async handler(actor, input) {
    return runInTenantContext(actor, async (tx) => {
      const method = await tx.payment_methods.findFirst({
        where: { id: input.id, tenant_id: actor.tenantId },
        select: { id: true, scope: true, store_id: true, is_customer_credit: true },
      });
      if (!method) throw new UserFacingError("That payment method doesn't exist.");
      if (method.is_customer_credit) {
        throw new UserFacingError("Store credit doesn't use an account.");
      }
      if (method.store_id) await assertStoreAccess(actor, method.store_id, { allowInactive: true });

      const accountId = await assertAccountFitsMethod(tx, actor.tenantId, input.accountId, {
        scope: toScope(method.scope),
        storeId: method.store_id,
      });
      const updated = await tx.payment_methods.update({
        where: { id: method.id },
        data: { payment_account_id: accountId },
        select: PAYMENT_METHOD_SELECT,
      });
      return toPaymentMethodDto(updated);
    });
  },
});
