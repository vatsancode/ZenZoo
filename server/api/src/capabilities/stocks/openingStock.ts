import type { CapabilityActor } from "@zenzoo/types";
import type { TenantTx } from "../../shared/tenantContext";
import { generateBarcode } from "../purchases/barcode";
import { assertVariantQuantities } from "../../shared/quantity";
import { fillShortfalls } from "../sales/stock";
import { UserFacingError } from "../../shared/errors";

/** The least a batch started by hand may cost per unit. Nothing is free; ₹0 would hide the real cost. */
export const MIN_BATCH_UNIT_COST = 1;

/**
 * Every batch started by hand (opening stock on a new product or variant, or Add stock as a new
 * batch) needs a real cost per unit, at least ₹1, so stock value and profit aren't overstated.
 */
export function assertBatchUnitCost(unitCost: unknown): asserts unitCost is number {
  if (
    typeof unitCost !== "number" ||
    !Number.isFinite(unitCost) ||
    unitCost < MIN_BATCH_UNIT_COST
  ) {
    throw new UserFacingError("Enter the cost per unit, at least ₹1.");
  }
  if (Number(unitCost.toFixed(2)) !== unitCost) {
    throw new UserFacingError("Use at most 2 decimal places for the cost, like 49.50.");
  }
}

export interface RecordOpeningStockInput {
  storeId: string;
  variantId: string;
  quantity: number;
  unitCost: number;
  /** A past day (YYYY-MM-DD) the stock really arrived on - omit to stamp it with right now. */
  date?: string;
  /** Free-text reason, stored as the movement's `reason` - e.g. why stock is starting outside a purchase. */
  reason?: string;
}

/**
 * Records a variant's starting stock as a real, honestly-labeled batch -
 * not a disguised purchase. inventory_batches_origin_check allows a batch
 * to have neither a purchase_item_id nor a sale_return_item_id (just
 * "not both"), and stock_movements_reference_pair_check already allows a
 * movement with no reference at all - so this needs no schema concept
 * beyond what both tables already had. Same two-step shape every other
 * kind of stock entry uses (see receiveLines): one batch row, one
 * movement row - trg_stock_movements_apply_to_batch is what actually
 * raises available_quantity, same as it does for a purchase.
 */
export interface RecordedOpeningStock {
  batchId: string;
  movementId: string;
}

export async function recordOpeningStock(
  tx: TenantTx,
  actor: CapabilityActor,
  input: RecordOpeningStockInput,
): Promise<RecordedOpeningStock> {
  // Checked here too, so no future caller can start a batch at ₹0.
  assertBatchUnitCost(input.unitCost);
  await assertVariantQuantities(tx, [{ variantId: input.variantId, quantity: input.quantity }]);
  // A bare date would read as midnight UTC (5:30 AM in India), sorting it ahead of the
  // day's real changes. Right now when no date is given; midday India time for a past day.
  const occurredAt = input.date ? new Date(`${input.date}T12:00:00+05:30`) : new Date();

  const batch = await tx.inventory_batches.create({
    data: {
      tenant_id: actor.tenantId,
      store_id: input.storeId,
      variant_id: input.variantId,
      barcode: generateBarcode(),
      received_quantity: input.quantity,
      unit_cost: input.unitCost,
      received_at: occurredAt,
    },
    select: { id: true },
  });

  const movement = await tx.stock_movements.create({
    data: {
      tenant_id: actor.tenantId,
      store_id: input.storeId,
      variant_id: input.variantId,
      batch_id: batch.id,
      movement_type: "OPENING_STOCK",
      quantity: input.quantity,
      reason: input.reason?.trim() || null,
      occurred_at: occurredAt,
      created_by: actor.userId,
    },
    select: { id: true },
  });

  // Stock that wasn't recorded until now first pays what till sales are still owed.
  await fillShortfalls(tx, actor, [
    {
      storeId: input.storeId,
      variantId: input.variantId,
      batchId: batch.id,
      quantity: input.quantity,
    },
  ]);

  return { batchId: batch.id, movementId: movement.id };
}
