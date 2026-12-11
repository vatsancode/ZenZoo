import { UserFacingError } from "../../shared/errors";
import { defineCapability } from "../capability";
import { runInTenantContext } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { PRODUCT_SELECT, toProductDto, type ProductDto } from "../products/dto";
import { hsnData } from "../products/gst";

export interface UpdateProductInput {
  id: string;
  name: string;
  categoryId: string;
  /** Left out, the code stays as it is; empty clears it. */
  hsnCode?: string | null;
}

/**
 * Sellable-level fields only - name, category and HSN code. `kind` is immutable
 * (trg_sellables_prevent_identity_change) and `status` is its own
 * capability (archiveProduct) since it's a distinct, guarded action, not an
 * ordinary field edit. Variants are never touched here - see
 * createVariant/updateVariant.
 */
export const updateProduct = defineCapability<UpdateProductInput, ProductDto>({
  name: "updateProduct",
  kind: "action",
  requiredPermission: "stocks:edit",
  async handler(actor, input) {
    const name = input.name.trim();
    if (!name) throw new UserFacingError("Give the product a name.");

    const hsn = hsnData(input.hsnCode);

    return runInTenantContext(actor, async (tx) => {
      const existing = await tx.sellables.findFirst({
        where: { id: input.id, tenant_id: actor.tenantId },
        select: { store_id: true },
      });
      if (!existing) throw new UserFacingError("That product doesn't exist.");
      await assertStoreAccess(actor, existing.store_id);

      {
        const category = await tx.categories.findFirst({
          where: { id: input.categoryId, tenant_id: actor.tenantId, store_id: existing.store_id },
          select: { id: true },
        });
        if (!category) throw new UserFacingError("That category doesn't exist.");
      }

      const updated = await tx.sellables.update({
        where: { id: input.id },
        data: { name, category_id: input.categoryId, ...hsn },
        select: PRODUCT_SELECT,
      });
      return toProductDto(updated);
    });
  },
});
