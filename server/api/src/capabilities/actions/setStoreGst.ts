import { checkGst, type GstDetails } from "@zenzoo/pricing";
import { UserFacingError } from "../../shared/errors";
import { defineCapability } from "../capability";
import { runInTenantContext } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { cleanName } from "../../shared/names";

export interface SetStoreGstInput extends GstDetails {
  storeId: string;
}

/**
 * Switches a store's GST on or off and saves the details its bills will carry. Switching it off
 * keeps them. A turned-off store can still be edited.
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
      typeof input.address !== "string"
    ) {
      throw new UserFacingError("Fill in the GST details.");
    }
    await assertStoreAccess(actor, input.storeId, { allowInactive: true });

    const gst: GstDetails = {
      enabled: input.enabled,
      gstin: input.gstin.trim().toUpperCase(),
      businessName: cleanName(input.businessName),
      address: input.address.replace(/\u0000/g, "").trim(),
    };
    const problem = Object.values(checkGst(gst))[0];
    if (problem) throw new UserFacingError(problem);

    return runInTenantContext(actor, async (tx) => {
      const { count } = await tx.stores.updateMany({
        where: { id: input.storeId, tenant_id: actor.tenantId },
        data: {
          gst_enabled: gst.enabled,
          gstin: gst.gstin || null,
          gst_business_name: gst.businessName || null,
          gst_address: gst.address || null,
        },
      });
      if (count === 0) throw new UserFacingError("That store doesn't exist.");
      return gst;
    });
  },
});
