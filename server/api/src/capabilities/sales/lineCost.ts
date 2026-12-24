import { addQuantities, toQuantity, toThousandths } from "../../shared/quantity";

/** One batch a sale line's units came out of. */
interface SoldFromBatch {
  id: string;
  quantity: { toString(): string };
  inventory_batches: { unit_cost: { toNumber(): number } };
}

interface ReturnedToBatch {
  sale_item_batch_id: string;
  quantity: { toString(): string };
}

/** Units brought back against each batch they were sold from, across a sale's completed returns. */
export function returnedByBatch(
  returns: { sale_return_items: ReturnedToBatch[] }[],
): Map<string, number> {
  const back = new Map<string, number>();
  for (const item of returns.flatMap((ret) => ret.sale_return_items)) {
    const before = back.get(item.sale_item_batch_id) ?? 0;
    back.set(item.sale_item_batch_id, addQuantities(before, toQuantity(item.quantity)));
  }
  return back;
}

/**
 * What a sale line's units cost to buy, and how much of that came back with returned units, in
 * paise. Returned units go back into stock at the cost of the batch they were sold from, so profit
 * must take off that same cost: an average over the line disagrees with stock whenever its batches
 * cost different amounts. Each batch is rounded once, so a line returned in full leaves no cost.
 */
export function lineCost(
  batches: SoldFromBatch[],
  returned: Map<string, number>,
): { cost: number; returnedCost: number } {
  let cost = 0;
  let returnedCost = 0;
  for (const batch of batches) {
    const unitPaise = Math.round(batch.inventory_batches.unit_cost.toNumber() * 100);
    const costOf = (quantity: number) => Math.round((toThousandths(quantity) * unitPaise) / 1000);
    cost += costOf(toQuantity(batch.quantity));
    returnedCost += costOf(returned.get(batch.id) ?? 0);
  }
  return { cost, returnedCost };
}
