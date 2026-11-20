import { z } from "zod";
import { defineCapability } from "../capability";
import { runInTenantContext } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { sortByPlacement } from "../../shared/placement";
import { usableByStore } from "../payments/scope";
import {
  PAYMENT_METHOD_SELECT,
  toPaymentMethodDto,
  type PaymentMethodDto,
} from "../paymentMethods/dto";

export interface ListPaymentMethodsInput {
  /** The store's methods: the business-wide ones plus that store's own. Left out, every method in the business. */
  storeId?: string;
}

export const listPaymentMethods = defineCapability<ListPaymentMethodsInput, PaymentMethodDto[]>({
  name: "listPaymentMethods",
  kind: "read",
  description:
    "List the ways customers can pay, such as Cash, UPI and Card, each with its id, name, short code, status (active or disabled), whether it is a built-in method, its scope (global for the whole business, local for one store), the store it belongs to if local, and the account its money lands in. Pass storeId to get what one store can use (business-wide methods plus that store's own); leave it out for every method in the business.",
  input: z.object({
    storeId: z.string().optional().describe("A store's id, from listStores."),
  }),
  requiredPermission: "settings:view",
  async handler(actor, input) {
    if (input.storeId) await assertStoreAccess(actor, input.storeId, { allowInactive: true });
    return runInTenantContext(actor, async (tx) => {
      const rows = await tx.payment_methods.findMany({
        where: {
          tenant_id: actor.tenantId,
          ...(input.storeId ? usableByStore(input.storeId) : {}),
        },
        select: PAYMENT_METHOD_SELECT,
      });
      return sortByPlacement(rows).map(toPaymentMethodDto);
    });
  },
});
