import { UserFacingError } from "../../shared/errors";
import { Prisma } from "@prisma/client";
import { defineCapability } from "../capability";
import { runInTenantContext } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { assertFits, cleanName, firstFreeCode } from "../../shared/names";
import { assertAccountFitsMethod, usableByStore } from "../payments/scope";
import {
  PAYMENT_METHOD_SELECT,
  toPaymentMethodDto,
  type PaymentMethodDto,
} from "../paymentMethods/dto";

export interface CreatePaymentMethodInput {
  /** The store the method is for. A method made from a store's Settings belongs to that store only. */
  storeId: string;
  name: string;
  /** The account its money lands in: one of the store's own, or a business-wide one. */
  accountId: string;
}

const NAME_TAKEN = "There is already a payment method with that name.";

/**
 * Adds a payment method for one store (a "local" method). It must say which account its money goes
 * into, so a sale never has to ask. Business-wide methods are not made here.
 */
export const createPaymentMethod = defineCapability<CreatePaymentMethodInput, PaymentMethodDto>({
  name: "createPaymentMethod",
  kind: "action",
  requiredPermission: "settings:edit",
  async handler(actor, input) {
    await assertStoreAccess(actor, input.storeId);
    const name = cleanName(input.name);
    if (!name) throw new UserFacingError("Enter a name for the payment method.");
    assertFits(name, 100, "The payment method name");

    // payment_methods_code_format_check: upper-case, [A-Z0-9_]+ only. A name with no English
    // letters (Tamil, an emoji) leaves nothing, so it starts from METHOD instead.
    const baseCode =
      name
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "") || "METHOD";

    try {
      return await runInTenantContext(actor, async (tx) => {
        const accountId = await assertAccountFitsMethod(tx, actor.tenantId, input.accountId, {
          scope: "local",
          storeId: input.storeId,
        });

        // Names and codes must not clash with anything this store already sees: its own methods
        // and the business-wide ones.
        const clash = await tx.payment_methods.findFirst({
          where: {
            tenant_id: actor.tenantId,
            ...usableByStore(input.storeId),
            name: { equals: name, mode: "insensitive" },
          },
          select: { id: true },
        });
        if (clash) throw new UserFacingError(NAME_TAKEN);

        const code = await firstFreeCode(baseCode, "_", 30, async (candidate) => {
          const taken = await tx.payment_methods.findFirst({
            where: { tenant_id: actor.tenantId, ...usableByStore(input.storeId), code: candidate },
            select: { id: true },
          });
          return taken !== null;
        });

        const created = await tx.payment_methods.create({
          data: {
            tenant_id: actor.tenantId,
            name,
            code,
            scope: "local",
            store_id: input.storeId,
            payment_account_id: accountId,
          },
          select: PAYMENT_METHOD_SELECT,
        });
        return toPaymentMethodDto(created);
      });
    } catch (error) {
      // payment_methods_local_code_unique - only if the same method was added at the same moment
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new UserFacingError(NAME_TAKEN);
      }
      throw error;
    }
  },
});
