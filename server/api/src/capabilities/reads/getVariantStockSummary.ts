import { Prisma } from "@prisma/client";
import { z } from "zod";
import { defineCapability } from "../capability";
import { runInTenantContext } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { UserFacingError } from "../../shared/errors";
import { MIN_BATCH_UNIT_COST } from "../stocks/openingStock";

export interface GetVariantStockSummaryInput {
  variantId: string;
}

export interface VariantStockSummaryDto {
  /** Units in stock now, in the item's own unit. */
  onHand: number;
  /** Each batch's units left × that batch's cost, added up. Rupees as decimal text. */
  valueAtCost: string;
  /** valueAtCost ÷ onHand, to 2 decimal places; null with nothing in stock. */
  averageCost: string | null;
  /** What the newest stock that came in cost per unit; null if none ever came in at ₹1 or more. */
  latestCost: string | null;
  /** Day (YYYY-MM-DD, India time) of the newest stock bought through a purchase, or null. */
  lastPurchasedOn: string | null;
  /** Day (YYYY-MM-DD, India time) of the newest sale, or null. */
  lastSoldOn: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** docs/stock-chunks.md, chunk 3: the Overview's figures, worked out batch by batch. */
export const getVariantStockSummary = defineCapability<
  GetVariantStockSummaryInput,
  VariantStockSummaryDto
>({
  name: "getVariantStockSummary",
  kind: "read",
  description:
    "The stock figures for one product variant at its store: units on hand, stock value at cost (each batch's units left times that batch's own cost, added up), the average cost per unit, the latest cost per unit paid, and the days it was last purchased and last sold. Money is decimal text in rupees.",
  input: z.object({
    variantId: z.string().describe("The product variant's id."),
  }),
  requiredPermission: "stocks:view",
  async handler(actor, input) {
    if (!UUID.test(input.variantId)) throw new UserFacingError("That variant doesn't exist.");
    return runInTenantContext(actor, async (tx) => {
      const variant = await tx.variants.findFirst({
        where: { id: input.variantId, tenant_id: actor.tenantId },
        select: { store_id: true },
      });
      if (!variant) throw new UserFacingError("That variant doesn't exist.");
      await assertStoreAccess(actor, variant.store_id);

      const [stock] = await tx.$queryRaw<
        { qty: Prisma.Decimal | null; value: Prisma.Decimal | null }[]
      >`
        SELECT sum(available_quantity) qty, sum(available_quantity * unit_cost) value
          FROM inventory_batches
         WHERE tenant_id = ${actor.tenantId}::uuid AND store_id = ${variant.store_id}::uuid
           AND variant_id = ${input.variantId}::uuid AND available_quantity > 0`;
      // Newest batch first by when it arrived; batches saved at ₹0 before the ₹1 rule are skipped.
      const latest = await tx.inventory_batches.findFirst({
        where: {
          tenant_id: actor.tenantId,
          store_id: variant.store_id,
          variant_id: input.variantId,
          unit_cost: { gte: MIN_BATCH_UNIT_COST },
        },
        orderBy: [{ received_at: "desc" }, { created_at: "desc" }],
        select: { unit_cost: true },
      });
      const [dates] = await tx.$queryRaw<{ bought: string | null; sold: string | null }[]>`
        SELECT to_char(max(occurred_at) FILTER (WHERE movement_type = 'PURCHASED') AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') bought,
               to_char(max(occurred_at) FILTER (WHERE movement_type = 'SOLD') AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') sold
          FROM stock_movements
         WHERE tenant_id = ${actor.tenantId}::uuid AND store_id = ${variant.store_id}::uuid
           AND variant_id = ${input.variantId}::uuid`;

      const qty = stock?.qty ?? new Prisma.Decimal(0);
      const value = (stock?.value ?? new Prisma.Decimal(0)).toDecimalPlaces(2);
      return {
        onHand: qty.toNumber(),
        valueAtCost: value.toFixed(2),
        averageCost: qty.gt(0) ? value.div(qty).toDecimalPlaces(2).toFixed(2) : null,
        latestCost: latest ? latest.unit_cost.toFixed(2) : null,
        lastPurchasedOn: dates?.bought ?? null,
        lastSoldOn: dates?.sold ?? null,
      };
    });
  },
});
