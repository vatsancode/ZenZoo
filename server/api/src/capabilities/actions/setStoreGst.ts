import { checkGstForStore, gstBillAddress, type GstDetails } from "@zenzoo/pricing";
import { UserFacingError } from "../../shared/errors";
import { defineCapability } from "../capability";
import { runInTenantContext } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { cleanName } from "../../shared/names";
import { DETAILS_SELECT, detailsFromRow } from "../stores/storeDetails";

export interface SetStoreGstInput extends GstDetails {
  storeId: string;
}

/**
 * Switches a store's GST on or off and saves the details its bills will carry. Switching it off
 * keeps them. A turned-off store can still be edited.
 *
 * With "same as store address" on, bills take the store's address at the time of each sale
 * (see priceSale), so editing the store's address moves the GST address with it.
 */
export const setStoreGst = defineCapability<SetStoreGstInput, GstDetails>({
  name: "setStoreGst",
  kind: "action",
  requiredPermission: "settings:edit",
  async handler(actor, input) {
    if (
      typeof input.enabled !== "boolean" ||
      typeof input.gstin !== "string" ||
      typeof input.businessName !== "string" ||
      typeof input.address !== "string" ||
      typeof input.addressSame !== "boolean"
    ) {
      throw new UserFacingError("Fill in the GST details.");
    }
    await assertStoreAccess(actor, input.storeId, { allowInactive: true });

    const gst: GstDetails = {
      enabled: input.enabled,
      gstin: input.gstin.trim().toUpperCase(),
      businessName: cleanName(input.businessName),
      address: input.address.replaceAll("\u0000", "").trim(),
      addressSame: input.addressSame,
    };

    return runInTenantContext(actor, async (tx) => {
      const store = await tx.stores.findFirst({
        where: { id: input.storeId, tenant_id: actor.tenantId },
        select: DETAILS_SELECT,
      });
      if (!store) throw new UserFacingError("That store doesn't exist.");

      const details = detailsFromRow(store);
      const problem = Object.values(checkGstForStore(gst, details))[0];
      if (problem) throw new UserFacingError(problem);

      await tx.stores.updateMany({
        where: { id: input.storeId, tenant_id: actor.tenantId },
        data: {
          gst_enabled: gst.enabled,
          gstin: gst.gstin || null,
          gst_business_name: gst.businessName || null,
          // Kept even while the switch is on, so turning it off brings the typed one back. With
          // nothing typed, the store's address is kept here, since GST on needs one saved.
          gst_address: gst.address || (gst.addressSame ? gstBillAddress(gst, details) : "") || null,
          gst_address_same: gst.addressSame,
        },
      });
      return gst;
    });
  },
});
