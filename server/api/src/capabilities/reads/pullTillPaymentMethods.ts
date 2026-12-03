import { defineCapability } from "../capability";
import { runInTenantContext } from "../../shared/tenantContext";
import { sortByPlacement } from "../../shared/placement";
import { usableByStore } from "../payments/scope";

export interface PullTillPaymentMethodsInput {
  /** The till's own store, taken from its pairing. */
  storeId: string;
}

export interface TillPaymentMethods {
  /** In the order the till shows them. */
  methods: { id: string; code: string; name: string; updatedAt: string }[];
}

/**
 * Every way of taking money a till may offer right now, for its saved copy. The list is small, so
 * it is always sent whole. It matches what a sale accepts (see resolveMethodAccount): active,
 * business-wide or this store's own, not customer credit, and linked to an active account the
 * store may use. Account details never leave the server.
 */
export const pullTillPaymentMethods = defineCapability<
  PullTillPaymentMethodsInput,
  TillPaymentMethods
>({
  name: "pullTillPaymentMethods",
  kind: "read",
  requiredPermission: "pos:view",
  async handler(actor, input) {
    return runInTenantContext(actor, async (tx) => {
      const rows = await tx.payment_methods.findMany({
        where: {
          tenant_id: actor.tenantId,
          status: "active",
          is_customer_credit: false,
          ...usableByStore(input.storeId),
          payment_accounts: { is: { status: "active", ...usableByStore(input.storeId) } },
        },
        select: { id: true, code: true, name: true, sort_order: true, updated_at: true },
      });
      return {
        methods: sortByPlacement(rows).map((row) => ({
          id: row.id,
          code: row.code,
          name: row.name,
          updatedAt: row.updated_at.toISOString(),
        })),
      };
    });
  },
});
