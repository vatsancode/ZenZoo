import { z } from "zod";
import { defineCapability } from "../capability";
import { runInTenantContext } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { addQuantities, toQuantity } from "../../shared/quantity";

export interface ListTillItemsInput {
  storeId: string;
}

/** One thing the till can ring up - a single variant of a catalogue item. */
export interface TillItemDto {
  variantId: string;
  sellableId: string;
  /** "Product - Variant" when a product has several variants, else just the product's name. */
  name: string;
  sku: string | null;
  categoryName: string;
  kind: "product" | "made_to_order";
  price: string;
  /** Percent. "0" while the store's GST is off. */
  gstRate: string;
  gstIncluded: boolean;
  /** Made-to-order items priced per order - price is entered at the till. */
  customPrice: boolean;
  unit: string;
  /** Whether the quantity may have decimals - weighed or measured goods. */
  unitAllowsDecimals: boolean;
  /** Units on hand across all batches; null for made-to-order items, which aren't counted. */
  onHand: number | null;
  /** Cost of the batch the next sale would draw from (oldest first), for the profit preview; null when none. */
  nextUnitCost: string | null;
  /** The batches with stock left, in the order a sale draws from them. Empty for made-to-order items. */
  batches: { quantity: number; unitCost: string }[];
}

/**
 * The till's item list: the catalogue (is_sellable, active), one row per
 * active variant. Stock comes from inventory_batches.available_quantity,
 * the same trigger-maintained number listStockPage adds up.
 */
export const listTillItems = defineCapability<ListTillItemsInput, TillItemDto[]>({
  name: "listTillItems",
  kind: "read",
  description:
    "Everything a store can ring up at the till: one row per active variant of each sellable item, with price, unit, units on hand (null for made-to-order items, which are not counted) the cost of the next batch a sale would draw from, and every batch with stock left (quantity and unit cost) in the order sales draw from them. Get storeId from listStores. Prices and costs are decimal text in rupees. Made-to-order items marked customPrice have their price entered at the till.",
  input: z.object({
    storeId: z.string().describe("The store's id, from listStores."),
  }),
  requiredPermission: "pos:view",
  async handler(actor, input) {
    await assertStoreAccess(actor, input.storeId);

    return runInTenantContext(actor, async (tx) => {
      const store = await tx.stores.findFirstOrThrow({
        where: { id: input.storeId, tenant_id: actor.tenantId },
        select: { gst_enabled: true },
      });
      const sellables = await tx.sellables.findMany({
        where: {
          tenant_id: actor.tenantId,
          store_id: input.storeId,
          is_sellable: true,
          // Switched off in the catalogue: stays listed there but can't be rung up.
          catalogue_enabled: true,
          status: "active",
        },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          kind: true,
          pricing_mode: true,
          categories: { select: { name: true } },
          variants: {
            where: { status: "active" },
            orderBy: { created_at: "asc" },
            select: {
              id: true,
              name: true,
              sku: true,
              base_price: true,
              gst_rate: true,
              gst_included: true,
              units: { select: { code: true, allow_decimals: true } },
              inventory_batches: {
                where: { available_quantity: { gt: 0 } },
                // The same order takeStock sells in.
                orderBy: [{ received_at: "asc" }, { id: "asc" }],
                select: { available_quantity: true, unit_cost: true },
              },
            },
          },
        },
      });

      return sellables.flatMap((sellable) =>
        sellable.variants.map((variant): TillItemDto => {
          const isProduct = sellable.kind === "product";
          const several = sellable.variants.length > 1;
          return {
            variantId: variant.id,
            sellableId: sellable.id,
            name: several ? `${sellable.name} - ${variant.name}` : sellable.name,
            sku: variant.sku,
            categoryName: sellable.categories.name,
            kind: isProduct ? "product" : "made_to_order",
            price: variant.base_price.toString(),
            customPrice: sellable.pricing_mode === "custom",
            gstRate: store.gst_enabled ? variant.gst_rate.toString() : "0",
            gstIncluded: store.gst_enabled && variant.gst_included,
            unit: variant.units.code,
            unitAllowsDecimals: variant.units.allow_decimals,
            onHand: isProduct
              ? addQuantities(
                  ...variant.inventory_batches.map((batch) => toQuantity(batch.available_quantity)),
                )
              : null,
            nextUnitCost: variant.inventory_batches[0]?.unit_cost.toString() ?? null,
            batches: variant.inventory_batches.map((batch) => ({
              quantity: toQuantity(batch.available_quantity),
              unitCost: batch.unit_cost.toString(),
            })),
          };
        }),
      );
    });
  },
});
