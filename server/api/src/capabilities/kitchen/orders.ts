import type { Prisma } from "@prisma/client";
import { runInTenantContext, type TenantTx } from "../../shared/tenantContext";
import { billHolders, holdsOrder } from "../tableBills/access";
import { kitchenChanged } from "./changes";
import type { KitchenOrderInput } from "./input";
import { isOpen, kitchenStatus, MAX_OPEN_MS, type KitchenStatus } from "./status";

/**
 * Orders between a store's tills and its kitchen screen (docs/kitchen-orders.md).
 *
 * As with till sales (recordTillSale), the paired tablet is what is trusted here, not a signed-in
 * session: an order queued while the internet was down must still arrive after the session ran out.
 * Every change can be repeated safely, because a tablet that got no answer sends it again.
 */

export interface KitchenDevice {
  deviceId: string;
  tenantId: string;
  storeId: string;
  deviceType: "till" | "kitchen" | "table";
}

export interface KitchenOrderDto {
  id: string;
  billId: string;
  billName: string;
  number: number;
  status: KitchenStatus;
  paid: boolean;
  sentAt: string;
  items: {
    id: string;
    name: string;
    quantity: number;
    note: string;
    /** Null when the till didn't say: shown whatever a kitchen screen filters by. */
    category: { id: string; name: string } | null;
    started: boolean;
    done: boolean;
    cancelled: boolean;
    served: boolean;
  }[];
}

/** A change that can't be made. `code` tells the tablet which one; sending it again won't help. */
export class KitchenError extends Error {
  constructor(
    readonly status: 404 | 409,
    readonly code: "NOT_FOUND" | "KITCHEN_OFF" | "ID_TAKEN" | "ORDER_CLOSED",
    message: string,
  ) {
    super(message);
  }
}

const WITH_ITEMS = {
  kitchen_order_items: { orderBy: { line_number: "asc" } },
} satisfies Prisma.kitchen_ordersInclude;

type OrderRow = Prisma.kitchen_ordersGetPayload<{ include: typeof WITH_ITEMS }>;

function timesOf(row: OrderRow) {
  return {
    createdAt: row.created_at,
    servedAt: row.served_at,
    paidAt: row.paid_at,
    items: row.kitchen_order_items.map((item) => ({
      startedAt: item.started_at,
      doneAt: item.done_at,
      cancelledAt: item.cancelled_at,
      servedAt: item.served_at,
    })),
  };
}

function toDto(row: OrderRow): KitchenOrderDto {
  return {
    id: row.id,
    billId: row.bill_id,
    billName: row.bill_name,
    number: row.order_number,
    status: kitchenStatus(timesOf(row)),
    paid: row.paid_at !== null,
    sentAt: row.sent_at.toISOString(),
    items: row.kitchen_order_items.map((item) => ({
      id: item.id,
      name: item.name,
      quantity: Number(item.quantity),
      note: item.note,
      category:
        item.category_id && item.category_name
          ? { id: item.category_id, name: item.category_name }
          : null,
      started: item.started_at !== null,
      done: item.done_at !== null,
      cancelled: item.cancelled_at !== null,
      served: item.cancelled_at === null && (item.served_at ?? row.served_at) !== null,
    })),
  };
}

const contextOf = (device: KitchenDevice) => ({
  tenantId: device.tenantId,
  userId: device.deviceId,
});

/** The orders a till or table tablet may see and change. */
async function onlyHeldBy(
  tx: TenantTx,
  device: KitchenDevice,
  rows: OrderRow[],
): Promise<OrderRow[]> {
  const bills = rows.map((row) => row.bill_id);
  const holders = await billHolders(tx, device.tenantId, bills);
  return rows.filter((row) => holdsOrder(device.deviceId, row, holders));
}

/** Everything the kitchen was sent from one bill, served and cancelled ones too. */
export async function kitchenOrdersOf(
  tx: TenantTx,
  tenantId: string,
  billId: string,
): Promise<KitchenOrderDto[]> {
  const rows = await tx.kitchen_orders.findMany({
    where: { tenant_id: tenantId, bill_id: billId },
    orderBy: [{ sent_at: "asc" }, { id: "asc" }],
    include: WITH_ITEMS,
  });
  return rows.map(toDto);
}

/**
 * The orders still open, oldest first: the whole store's for a kitchen screen, its own for a till or
 * table tablet (tableBills/access.ts says which those are).
 * `now` is this server's clock, so a tablet with a wrong one still shows the right waiting time.
 */
export async function listKitchenOrders(device: KitchenDevice): Promise<{
  enabled: boolean;
  now: string;
  orders: KitchenOrderDto[];
  /** For a kitchen screen: what its filter can hide. It has no other way to know the menu. */
  categories?: { id: string; name: string }[];
}> {
  const now = new Date();
  return runInTenantContext(contextOf(device), async (tx) => {
    const store = await tx.stores.findFirst({
      where: { tenant_id: device.tenantId, id: device.storeId },
      select: { kitchen_enabled: true },
    });
    const found = await tx.kitchen_orders.findMany({
      where: {
        tenant_id: device.tenantId,
        store_id: device.storeId,
        served_at: null,
        created_at: { gt: new Date(now.getTime() - MAX_OPEN_MS) },
      },
      orderBy: [{ sent_at: "asc" }, { id: "asc" }],
      include: WITH_ITEMS,
    });
    const rows = device.deviceType === "kitchen" ? found : await onlyHeldBy(tx, device, found);
    const categories =
      device.deviceType === "kitchen"
        ? await tx.categories.findMany({
            where: { tenant_id: device.tenantId, store_id: device.storeId, parent_id: null },
            orderBy: [{ name: "asc" }, { id: "asc" }],
            select: { id: true, name: true },
          })
        : undefined;
    return {
      enabled: store?.kitchen_enabled ?? false,
      now: now.toISOString(),
      orders: rows
        .filter((row) =>
          isOpen(timesOf(row), device.deviceType === "kitchen" ? "kitchen" : "till", now),
        )
        .map(toDto),
      ...(categories ? { categories } : {}),
    };
  });
}

/** Saves an order a till sends. The same order sent again is answered, not saved twice. */
export async function sendKitchenOrder(
  till: KitchenDevice,
  input: KitchenOrderInput,
): Promise<KitchenOrderDto> {
  const order = await runInTenantContext(contextOf(till), async (tx) => {
    const { count } = await tx.kitchen_orders.createMany({
      data: {
        tenant_id: till.tenantId,
        id: input.id,
        store_id: till.storeId,
        pos_device_id: till.deviceId,
        bill_id: input.billId,
        bill_name: input.billName,
        order_number: input.number,
        sent_at: new Date(Date.now() - input.heldSeconds * 1000),
      },
      skipDuplicates: true,
    });
    if (count === 1) {
      const store = await tx.stores.findFirst({
        where: { tenant_id: till.tenantId, id: till.storeId },
        select: { kitchen_enabled: true },
      });
      // Undoes the insert above; checked after it so an order already saved is still answered.
      if (!store?.kitchen_enabled) {
        throw new KitchenError(
          409,
          "KITCHEN_OFF",
          "Kitchen orders are switched off for this store.",
        );
      }
      await tx.kitchen_order_items.createMany({
        data: input.items.map((item, index) => ({
          tenant_id: till.tenantId,
          order_id: input.id,
          id: item.id,
          line_number: index + 1,
          variant_id: item.variantId ?? null,
          category_id: item.category?.id ?? null,
          category_name: item.category?.name ?? null,
          name: item.name,
          quantity: item.quantity,
          note: item.note,
        })),
      });
    }
    const saved = await tx.kitchen_orders.findFirst({
      where: { tenant_id: till.tenantId, id: input.id, pos_device_id: till.deviceId },
      include: WITH_ITEMS,
    });
    if (!saved) {
      throw new KitchenError(409, "ID_TAKEN", "A different order is already saved under this id.");
    }
    return toDto(saved);
  });
  kitchenChanged(till);
  return order;
}

/** Changes one order, taking turns with anyone else changing it, and returns it as it is now. */
async function changeOrder(
  device: KitchenDevice,
  orderId: string,
  change: (tx: TenantTx, order: OrderRow, now: Date) => Promise<void>,
): Promise<KitchenOrderDto> {
  const order = await runInTenantContext(contextOf(device), async (tx) => {
    await tx.$queryRaw`
      SELECT 1 FROM kitchen_orders
       WHERE tenant_id = ${device.tenantId}::uuid AND id = ${orderId}::uuid FOR UPDATE
    `;
    const find = () =>
      tx.kitchen_orders.findFirst({
        where: { tenant_id: device.tenantId, id: orderId, store_id: device.storeId },
        include: WITH_ITEMS,
      });
    const before = await find();
    const mine =
      before &&
      (device.deviceType === "kitchen" || (await onlyHeldBy(tx, device, [before])).length > 0);
    if (!mine) throw new KitchenError(404, "NOT_FOUND", "That order isn't here.");
    await change(tx, before, new Date());
    return toDto((await find()) as OrderRow);
  });
  kitchenChanged(device);
  return order;
}

function assertCooking(order: OrderRow): void {
  const status = kitchenStatus(timesOf(order));
  if (status === "served" || status === "cancelled") {
    throw new KitchenError(409, "ORDER_CLOSED", `This order was already ${status}.`);
  }
}

/** The items asked for; every one has to be on this order. */
function itemsOf(order: OrderRow, itemIds: string[]) {
  const items = order.kitchen_order_items.filter((item) => itemIds.includes(item.id));
  if (items.length !== new Set(itemIds).size) {
    throw new KitchenError(404, "NOT_FOUND", "That item isn't on this order.");
  }
  return items;
}

/** Sets a time on those items that aren't cancelled and don't have it yet. */
function stamp(
  tx: TenantTx,
  order: OrderRow,
  itemIds: string[],
  column: "started_at" | "done_at" | "served_at",
  now: Date,
) {
  return tx.kitchen_order_items.updateMany({
    where: {
      tenant_id: order.tenant_id,
      order_id: order.id,
      id: { in: itemIds },
      cancelled_at: null,
      [column]: null,
    },
    data: { [column]: now },
  });
}

/**
 * Kitchen: the cook has begun these items. A screen names the items it shows, because another
 * kitchen may be cooking the rest of the order.
 */
export function startKitchenItems(kitchen: KitchenDevice, orderId: string, itemIds: string[]) {
  return changeOrder(kitchen, orderId, async (tx, order, now) => {
    itemsOf(order, itemIds);
    assertCooking(order);
    await stamp(tx, order, itemIds, "started_at", now);
  });
}

/** Kitchen: ticks these items, again only the ones its screen shows. */
export function finishKitchenItems(kitchen: KitchenDevice, orderId: string, itemIds: string[]) {
  return changeOrder(kitchen, orderId, async (tx, order, now) => {
    itemsOf(order, itemIds);
    assertCooking(order);
    await stamp(tx, order, itemIds, "started_at", now);
    await stamp(tx, order, itemIds, "done_at", now);
  });
}

/** Kitchen: ticks one item, or takes the tick back. The last tick is what makes the order ready. */
export function tickKitchenItem(
  kitchen: KitchenDevice,
  orderId: string,
  itemId: string,
  done: boolean,
) {
  return changeOrder(kitchen, orderId, async (tx, order, now) => {
    const [item] = itemsOf(order, [itemId]);
    assertCooking(order);
    if (item?.cancelled_at) {
      throw new KitchenError(409, "ORDER_CLOSED", "This item was already cancelled.");
    }
    if (item?.served_at) {
      throw new KitchenError(409, "ORDER_CLOSED", "This item was already served.");
    }
    if (done) {
      await stamp(tx, order, [itemId], "started_at", now);
      await stamp(tx, order, [itemId], "done_at", now);
      return;
    }
    await tx.kitchen_order_items.updateMany({
      where: { tenant_id: order.tenant_id, order_id: order.id, id: itemId },
      data: { done_at: null },
    });
  });
}

/** Till: the food reached the customer. Allowed before the kitchen ticked it: the food decides. */
export function serveKitchenOrder(till: KitchenDevice, orderId: string) {
  return changeOrder(till, orderId, async (tx, order, now) => {
    const status = kitchenStatus(timesOf(order));
    if (status === "served") return;
    if (status === "cancelled") {
      throw new KitchenError(409, "ORDER_CLOSED", "This order was already cancelled.");
    }
    await tx.kitchen_orders.updateMany({
      where: { tenant_id: order.tenant_id, id: order.id },
      data: { served_at: now },
    });
  });
}

/** Serves the order itself once every item left on it has been. */
async function closeIfServed(tx: TenantTx, order: OrderRow, now: Date): Promise<void> {
  const left = await tx.kitchen_order_items.groupBy({
    by: ["order_id"],
    where: { tenant_id: order.tenant_id, order_id: order.id, cancelled_at: null },
    _count: { _all: true, served_at: true },
  });
  const count = left[0]?._count;
  // Nothing left means cancelled, not served.
  if (!count || count.served_at < count._all) return;
  await tx.kitchen_orders.updateMany({
    where: { tenant_id: order.tenant_id, id: order.id, served_at: null },
    data: { served_at: now },
  });
}

/**
 * Till: these items reached the customer, the rest of the order is still to come. An item that went
 * out was cooked, ticked or not.
 */
export function serveKitchenItems(till: KitchenDevice, orderId: string, itemIds: string[]) {
  return changeOrder(till, orderId, async (tx, order, now) => {
    itemsOf(order, itemIds);
    const status = kitchenStatus(timesOf(order));
    if (status === "served") return;
    if (status === "cancelled") {
      throw new KitchenError(409, "ORDER_CLOSED", "This order was already cancelled.");
    }
    await stamp(tx, order, itemIds, "started_at", now);
    await stamp(tx, order, itemIds, "done_at", now);
    await stamp(tx, order, itemIds, "served_at", now);
    await closeIfServed(tx, order, now);
  });
}

/** Till: takes items off the order. The kitchen still sees them, as cancelled. */
export function cancelKitchenItems(till: KitchenDevice, orderId: string, itemIds: string[]) {
  return changeOrder(till, orderId, async (tx, order, now) => {
    const items = itemsOf(order, itemIds);
    if (items.every((item) => item.cancelled_at)) return;
    if (order.served_at) {
      throw new KitchenError(409, "ORDER_CLOSED", "This order was already served.");
    }
    if (items.some((item) => item.served_at)) {
      throw new KitchenError(409, "ORDER_CLOSED", "This item was already served.");
    }
    await tx.kitchen_order_items.updateMany({
      where: {
        tenant_id: order.tenant_id,
        order_id: order.id,
        id: { in: itemIds },
        cancelled_at: null,
      },
      data: { cancelled_at: now },
    });
    // The last item still to come was cancelled, and the others are already out.
    await closeIfServed(tx, order, now);
  });
}

/** Till: the bill was renamed or paid. Applies to every order sent from it; paid is never undone. */
export async function updateKitchenBill(
  till: KitchenDevice,
  billId: string,
  bill: { name?: string; paid?: true },
): Promise<void> {
  await runInTenantContext(contextOf(till), async (tx) => {
    const holders = (await billHolders(tx, till.tenantId, [billId])).get(billId);
    if (holders && !holders.includes(till.deviceId)) return;
    const orders = {
      tenant_id: till.tenantId,
      store_id: till.storeId,
      bill_id: billId,
      // Both tablets that hold a table's bill may have sent some of its orders.
      ...(holders ? {} : { pos_device_id: till.deviceId }),
    };
    if (bill.name !== undefined) {
      await tx.kitchen_orders.updateMany({ where: orders, data: { bill_name: bill.name } });
    }
    if (bill.paid) {
      await tx.kitchen_orders.updateMany({
        where: { ...orders, paid_at: null },
        data: { paid_at: new Date() },
      });
    }
  });
  kitchenChanged(till);
}
