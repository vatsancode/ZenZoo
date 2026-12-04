import type { CapabilityActor } from "@zenzoo/types";
import type { TenantTx } from "../../shared/tenantContext";
import { addQuantities, subtractQuantity, toQuantity } from "../../shared/quantity";

/**
 * Makes everything that moves the same items' stock take turns. The app's database role can't lock
 * inventory_batches rows itself (it may not update them - only the stock-movement trigger does), so
 * this takes a per-item advisory lock held until the transaction ends. Two tills selling the last
 * piece at once then queue up: the second one reads the stock after the first has committed - instead
 * of hitting a raw "stock can't go negative" error. Locks are taken in sorted order so two
 * multi-item carts can never wait on each other.
 */
export async function lockItems(tx: TenantTx, variantIds: string[]) {
  for (const id of [...new Set(variantIds)].sort()) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${id}, 0))`;
  }
}

export interface SoldLine {
  saleItemId: string;
  variantId: string;
  quantity: number;
}

/** One sold quantity out of one batch: the allocation and the movement that lowers the stock. */
async function takeFromBatch(
  tx: TenantTx,
  actor: CapabilityActor,
  storeId: string,
  line: SoldLine,
  batchId: string,
  occurredAt: Date,
  reason: string | null = null,
) {
  await tx.sale_item_batches.create({
    data: {
      tenant_id: actor.tenantId,
      store_id: storeId,
      variant_id: line.variantId,
      sale_item_id: line.saleItemId,
      batch_id: batchId,
      quantity: line.quantity,
    },
  });
  await tx.stock_movements.create({
    data: {
      tenant_id: actor.tenantId,
      store_id: storeId,
      variant_id: line.variantId,
      batch_id: batchId,
      movement_type: "SOLD",
      quantity: line.quantity,
      reference_type: "SALE_ITEM",
      reference_id: line.saleItemId,
      reason,
      occurred_at: occurredAt,
      created_by: actor.userId,
    },
  });
}

/**
 * Takes what there is for a sold line, oldest batches first (lockItems must already be held), and
 * returns how many units the recorded stock didn't have. The caller decides whether that is a
 * refusal or a shortfall.
 */
export async function takeStock(
  tx: TenantTx,
  actor: CapabilityActor,
  storeId: string,
  line: SoldLine,
  soldAt: Date,
  options: { allowShort: boolean },
): Promise<{ had: number; short: number }> {
  const rows = await tx.$queryRaw<{ id: string; available_quantity: { toString(): string } }[]>`
    SELECT id, available_quantity
      FROM inventory_batches
     WHERE tenant_id = ${actor.tenantId}::uuid
       AND store_id = ${storeId}::uuid
       AND variant_id = ${line.variantId}::uuid
       AND available_quantity > 0
     ORDER BY received_at ASC, id ASC`;
  // numeric comes back from raw SQL as a Decimal, not a number.
  const batches = rows.map((row) => ({
    id: row.id,
    available_quantity: toQuantity(row.available_quantity),
  }));

  const had = addQuantities(...batches.map((batch) => batch.available_quantity));
  if (had < line.quantity && !options.allowShort) {
    return { had, short: subtractQuantity(line.quantity, had) };
  }

  let remaining = line.quantity;
  for (const batch of batches) {
    if (remaining === 0) break;
    const take = Math.min(batch.available_quantity, remaining);
    await takeFromBatch(tx, actor, storeId, { ...line, quantity: take }, batch.id, soldAt);
    remaining = subtractQuantity(remaining, take);
  }
  return { had, short: remaining };
}

/**
 * A till sale's "short stock" flag closes by itself once nothing on the sale is owed any more (filled
 * by new stock, closed by a count, or the sale cancelled). It is marked with no person.
 */
export async function closeSettledShortFlags(
  tx: TenantTx,
  tenantId: string,
  saleIds: string[],
): Promise<void> {
  const ids = [...new Set(saleIds)];
  if (ids.length === 0) return;
  await tx.$executeRaw`
    UPDATE sale_flags f
       SET resolved_at = now(),
           resolution_note = 'Closed by itself: the stock owed was settled.'
     WHERE f.tenant_id = ${tenantId}::uuid
       AND f.kind = 'stock_short'
       AND f.resolved_at IS NULL
       AND f.sale_id = ANY(${ids}::uuid[])
       AND NOT EXISTS (
           SELECT 1 FROM sale_item_shortfalls s
             JOIN sale_items i ON i.tenant_id = s.tenant_id AND i.id = s.sale_item_id
            WHERE i.sale_id = f.sale_id AND s.closed_at IS NULL)`;
}

/** Stock that wasn't in the system until now: a delivery, opening stock or units added by hand. */
export interface NewStock {
  storeId: string;
  variantId: string;
  batchId: string;
  quantity: number;
}

/**
 * Newly recorded stock first pays what till sales are still owed, oldest sale first: each owed line
 * gets its batch, and so its real cost. Only the newly recorded units are used - stock that came
 * back through a return or a cancelled sale is physically on the shelf and is left alone. Call this
 * after the movement that added the stock, in the same transaction.
 */
export async function fillShortfalls(tx: TenantTx, actor: CapabilityActor, added: NewStock[]) {
  // Locked even when nothing is owed yet: a till sale saving right now could be about to owe some.
  await lockItems(
    tx,
    added.map((stock) => stock.variantId),
  );
  const settled: string[] = [];
  for (const stock of added) {
    const owed = await tx.sale_item_shortfalls.findMany({
      where: {
        tenant_id: actor.tenantId,
        store_id: stock.storeId,
        variant_id: stock.variantId,
        closed_at: null,
      },
      orderBy: [{ sale_items: { sales: { sold_at: "asc" } } }, { id: "asc" }],
      select: {
        id: true,
        sale_item_id: true,
        quantity: true,
        filled_quantity: true,
        sale_items: { select: { sale_id: true } },
      },
    });

    let left = stock.quantity;
    for (const shortfall of owed) {
      if (left === 0) break;
      const quantity = toQuantity(shortfall.quantity);
      const filled = toQuantity(shortfall.filled_quantity);
      const open = subtractQuantity(quantity, filled);
      const take = Math.min(open, left);
      if (take <= 0) continue;
      // The allocation first: the database allows it only while the shortfall still covers it.
      await takeFromBatch(
        tx,
        actor,
        stock.storeId,
        { saleItemId: shortfall.sale_item_id, variantId: stock.variantId, quantity: take },
        stock.batchId,
        new Date(),
        "Filled stock owed from a till sale",
      );
      const done = take === open;
      await tx.sale_item_shortfalls.update({
        where: { id: shortfall.id },
        data: {
          filled_quantity: addQuantities(filled, take),
          ...(done ? { closed_at: new Date(), closed_reason: "filled" } : {}),
        },
      });
      left = subtractQuantity(left, take);
      if (done) settled.push(shortfall.sale_items.sale_id);
    }
  }
  await closeSettledShortFlags(tx, actor.tenantId, settled);
}

/**
 * A stock count says what is really on the shelf, so units owed from till sales have already left
 * it: they are closed without taking stock, or they would be counted off twice. Returns how many
 * shortfalls were closed.
 */
export async function closeShortfallsByCount(
  tx: TenantTx,
  actor: CapabilityActor,
  storeId: string,
  variantId: string,
): Promise<number> {
  await lockItems(tx, [variantId]);
  const open = await tx.sale_item_shortfalls.findMany({
    where: { tenant_id: actor.tenantId, store_id: storeId, variant_id: variantId, closed_at: null },
    select: { sale_items: { select: { sale_id: true } } },
  });
  const closed = await tx.sale_item_shortfalls.updateMany({
    where: {
      tenant_id: actor.tenantId,
      store_id: storeId,
      variant_id: variantId,
      closed_at: null,
    },
    data: { closed_at: new Date(), closed_reason: "counted" },
  });
  await closeSettledShortFlags(
    tx,
    actor.tenantId,
    open.map((row) => row.sale_items.sale_id),
  );
  return closed.count;
}
