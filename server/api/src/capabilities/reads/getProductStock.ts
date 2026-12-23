import { z } from "zod";
import { defineCapability } from "../capability";
import { runInTenantContext } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { UserFacingError } from "../../shared/errors";
import { PRODUCT_SELECT, toProductDto } from "../products/dto";
import { withStock, type StockRowDto } from "./listStockPage";

export interface GetProductStockInput {
  productId: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * One product with its variants and their stock - all a product's stock or variants page needs,
 * instead of every product and the whole shop's stock. docs/stock-chunks.md, chunk 7.
 */
export const getProductStock = defineCapability<GetProductStockInput, StockRowDto>({
  name: "getProductStock",
  kind: "read",
  description:
    "One product with its variants (id, name, sku, unit, basePrice) and how much of each is in stock at its store, plus the total on hand and whether it is in stock. Get productId from listStockPage or listProducts.",
  input: z.object({
    productId: z.string().describe("The product's id."),
  }),
  requiredPermission: "stocks:view",
  async handler(actor, input) {
    if (!UUID.test(input.productId)) throw new UserFacingError("That product doesn't exist.");
    return runInTenantContext(actor, async (tx) => {
      const row = await tx.sellables.findFirst({
        where: { id: input.productId, tenant_id: actor.tenantId, kind: "product" },
        select: PRODUCT_SELECT,
      });
      if (!row) throw new UserFacingError("That product doesn't exist.");
      await assertStoreAccess(actor, row.store_id);
      const [product] = await withStock(tx, actor.tenantId, row.store_id, [toProductDto(row)]);
      return product!;
    });
  },
});
