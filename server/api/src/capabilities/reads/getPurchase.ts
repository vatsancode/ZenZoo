import { z } from "zod";
import { defineCapability } from "../capability";
import { runInTenantContext } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { UserFacingError } from "../../shared/errors";
import { PURCHASE_SELECT, toPurchaseDto, type PurchaseDto } from "../purchases/dto";

export interface GetPurchaseInput {
  id: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOT_FOUND = "That purchase doesn't exist.";

/** One purchase with its items and vendor name, so a screen never downloads the whole list. */
export const getPurchase = defineCapability<GetPurchaseInput, PurchaseDto>({
  name: "getPurchase",
  kind: "read",
  description:
    "One stock purchase by its id: vendor (supplierId and supplierName), reference number, purchase date, status (draft, ordered, received or cancelled), whether it was fully received, its subtotal, discount, tax, adjustment and total, and its items (variant, quantity, unit cost, line total, and how much has been received). Get ids from listPurchases. Money amounts are decimal text in rupees.",
  input: z.object({
    id: z.string().describe("The purchase's id, from listPurchases."),
  }),
  requiredPermission: "purchases:view",
  async handler(actor, input) {
    // A malformed id can't be a purchase; saying so avoids a database error.
    if (!UUID.test(input.id ?? "")) throw new UserFacingError(NOT_FOUND);
    return runInTenantContext(actor, async (tx) => {
      const row = await tx.purchases.findFirst({
        where: { id: input.id, tenant_id: actor.tenantId },
        select: PURCHASE_SELECT,
      });
      if (!row) throw new UserFacingError(NOT_FOUND);
      // Someone without access to the purchase's store is refused, same as for its list.
      await assertStoreAccess(actor, row.store_id);
      return toPurchaseDto(row);
    });
  },
});
