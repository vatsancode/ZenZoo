import { UserFacingError } from "../../shared/errors";
import { Prisma } from "@prisma/client";
import { defineCapability } from "../capability";
import { runInTenantContext } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { PURCHASE_SELECT, toPurchaseDto, type PurchaseDto } from "../purchases/dto";
import { receiveLines } from "../purchases/receiveLines";
import { computeTotals, type PurchaseLineInput } from "../purchases/totals";
import { assertVariantQuantities } from "../../shared/quantity";

export interface UpdatePurchaseInput {
  id: string;
  supplierId: string;
  referenceNumber?: string;
  purchaseDate: string;
  adjustmentAmount?: number;
  /** One tax amount for the whole bill - spread across the lines, see computeTotals. */
  taxAmount?: number;
  items: PurchaseLineInput[];
  /** The goods are already here: after saving, place the order and receive every line in full. */
  alreadyReceived?: boolean;
}

/**
 * Replaces the header and every line wholesale - only while still draft, matching the admin UI's
 * own restriction. With `alreadyReceived` the saved draft goes on through ordered to received in
 * the same transaction, the way recordReceivedPurchase does for a new purchase: either all of it
 * happens or the draft stays as it was.
 */
export const updatePurchase = defineCapability<UpdatePurchaseInput, PurchaseDto>({
  name: "updatePurchase",
  kind: "action",
  requiredPermission: "purchases:edit",
  async handler(actor, input) {
    if (input.items.length === 0)
      throw new UserFacingError("Add at least one line to the purchase.");
    for (const item of input.items) {
      if (item.quantity <= 0) throw new UserFacingError("Quantity must be more than zero.");
      if (item.unitCost < 0) throw new UserFacingError("Cost can't be negative.");
    }

    const totals = computeTotals(input.items, input.adjustmentAmount ?? 0, input.taxAmount ?? 0);

    try {
      return await runInTenantContext(actor, async (tx) => {
        await assertVariantQuantities(tx, input.items);
        const existing = await tx.purchases.findFirst({
          where: { id: input.id, tenant_id: actor.tenantId },
          select: { store_id: true, status: true },
        });
        if (!existing) throw new UserFacingError("That purchase doesn't exist.");
        await assertStoreAccess(actor, existing.store_id);
        if (existing.status !== "draft") {
          throw new UserFacingError("Only a draft purchase can be edited.");
        }

        const supplier = await tx.suppliers.findFirst({
          where: { id: input.supplierId, tenant_id: actor.tenantId },
          select: { id: true },
        });
        if (!supplier) throw new UserFacingError("That supplier doesn't exist.");

        for (const line of totals.lines) {
          const variant = await tx.variants.findFirst({
            where: { id: line.variantId, tenant_id: actor.tenantId, store_id: existing.store_id },
            select: { id: true },
          });
          if (!variant)
            throw new UserFacingError("One of these products doesn't belong to this store.");
        }

        await tx.purchases.update({
          where: { id: input.id },
          data: {
            supplier_id: input.supplierId,
            reference_number: input.referenceNumber?.trim() || null,
            purchase_date: new Date(input.purchaseDate),
            subtotal_amount: totals.subtotalAmount,
            discount_amount: totals.discountAmount,
            tax_amount: totals.taxAmount,
            adjustment_amount: input.adjustmentAmount ?? 0,
            total_amount: totals.totalAmount,
          },
        });

        // Wholesale replace - safe while draft, since no inventory_batches
        // can exist yet to reference these purchase_items rows.
        await tx.purchase_items.deleteMany({ where: { purchase_id: input.id } });
        await tx.purchase_items.createMany({
          data: totals.lines.map((line) => ({
            tenant_id: actor.tenantId,
            store_id: existing.store_id,
            purchase_id: input.id,
            variant_id: line.variantId,
            quantity: line.quantity,
            unit_cost: line.unitCost,
            discount_amount: line.discountAmount,
            tax_amount: line.taxAmount,
            line_total: line.lineTotal,
          })),
        });

        const read = async () =>
          toPurchaseDto(
            await tx.purchases.findUniqueOrThrow({
              where: { id: input.id },
              select: PURCHASE_SELECT,
            }),
          );
        const saved = await read();
        if (input.alreadyReceived !== true) return saved;

        await tx.purchases.update({ where: { id: input.id }, data: { status: "ordered" } });
        await receiveLines(tx, actor, {
          purchaseId: input.id,
          deliveryDate: input.purchaseDate,
          lines: saved.items.map((item) => ({ purchaseItemId: item.id, quantity: item.quantity })),
        });
        return read();
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new UserFacingError(
          "This vendor already has a purchase with that invoice number.",
        );
      }
      throw error;
    }
  },
});
