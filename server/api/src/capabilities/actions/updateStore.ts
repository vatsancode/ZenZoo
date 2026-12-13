import {
  DEFAULT_BILL_PAPER,
  isBillPaper,
  type BillPaper,
  type StoreDetails,
} from "@zenzoo/pricing";
import { UserFacingError } from "../../shared/errors";
import { defineCapability } from "../capability";
import { runInTenantContext } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { assertFits, cleanName } from "../../shared/names";
import {
  cleanedStoreDetails,
  detailsColumns,
  type StoreDetailsInput,
} from "../stores/storeDetails";

export interface UpdateStoreInput extends StoreDetailsInput {
  storeId: string;
  name: string;
  /** The paper its bills print on. Left out: kept as it is. */
  billPaper?: BillPaper;
}

export interface UpdatedStoreDto {
  id: string;
  name: string;
  details: StoreDetails;
  billPaper: BillPaper;
}

/**
 * Changes the name, address, phone and email. The code stays as it was, because it is printed on
 * receipts already issued, and the type stays as it was, because it decides which modules the
 * store gets. The address is needed every time, so a store made before addresses existed gets one
 * the next time it is edited. A turned-off store can still be edited.
 */
export const updateStore = defineCapability<UpdateStoreInput, UpdatedStoreDto>({
  name: "updateStore",
  kind: "action",
  requiredPermission: "settings:edit",
  async handler(actor, input) {
    await assertStoreAccess(actor, input.storeId, { allowInactive: true });

    const name = cleanName(input.name ?? "");
    if (!name) throw new UserFacingError("Enter a name for the store.");
    assertFits(name, 200, "The store name");
    const details = cleanedStoreDetails(input);
    if (input.billPaper !== undefined && !isBillPaper(input.billPaper)) {
      throw new UserFacingError("Choose the paper bills print on.");
    }

    return runInTenantContext(actor, async (tx) => {
      const clash = await tx.stores.findFirst({
        where: {
          tenant_id: actor.tenantId,
          id: { not: input.storeId },
          name: { equals: name, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (clash) throw new UserFacingError("You already have a store with that name.");

      const { count } = await tx.stores.updateMany({
        where: { id: input.storeId, tenant_id: actor.tenantId },
        data: {
          name,
          ...detailsColumns(details),
          ...(input.billPaper ? { bill_paper: input.billPaper } : {}),
        },
      });
      if (count === 0) throw new UserFacingError("That store doesn't exist.");
      const saved = await tx.stores.findFirstOrThrow({
        where: { id: input.storeId, tenant_id: actor.tenantId },
        select: { bill_paper: true },
      });
      return {
        id: input.storeId,
        name,
        details,
        billPaper: isBillPaper(saved.bill_paper) ? saved.bill_paper : DEFAULT_BILL_PAPER,
      };
    });
  },
});
