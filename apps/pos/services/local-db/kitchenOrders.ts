import { getDb, writeTransaction, type WriteTxn } from "./database";

/**
 * The kitchen orders this till has sent, and the changes to them the server has not heard yet
 * (docs/kitchen-orders.md). An order and its place in the queue are saved together, so an order that
 * shows as sent always reaches the kitchen in the end, and never twice.
 *
 * An order says which lines of its bill were sent. It stays while its bill is open, even once served.
 */

export type KitchenStatus = "new" | "preparing" | "ready" | "served" | "cancelled";

export interface KitchenItem {
  /** The bill line's id. */
  id: string;
  name: string;
  quantity: number;
  note: string;
  category: { id: string; name: string } | null;
  started: boolean;
  done: boolean;
  cancelled: boolean;
  /** Taken to the customer while the rest of the order was still to come. */
  served: boolean;
}

export interface KitchenOrder {
  id: string;
  billId: string;
  billName: string;
  number: number;
  status: KitchenStatus;
  paid: boolean;
  sentAt: string;
  items: KitchenItem[];
}

export interface SavedKitchenOrder extends KitchenOrder {
  /** The server doesn't have it yet. */
  waiting: boolean;
}

export type KitchenAction =
  | { action: "send"; orderId: string; billId: string }
  | { action: "served"; orderId: string; billId: string }
  | { action: "serve-items"; orderId: string; billId: string; itemIds: string[] }
  | { action: "cancel"; orderId: string; billId: string; itemIds: string[] }
  | { action: "bill"; orderId: null; billId: string; name?: string; paid?: true }
  | TableBillAction;

/**
 * Bills between the tables and the counter (docs/table-orders.md). They wait in this same queue, so
 * the counter never gets a bill before the kitchen orders that were made from it.
 */
export type TableBillAction = { orderId: null; billId: string; version: number } & (
  | { action: "bill-send"; name: string; lines: TableBillLine[] }
  | { action: "bill-take-back" }
  | { action: "bill-back"; name: string; lines: TableBillLine[] }
  | { action: "bill-close"; outcome: "paid" | "voided"; reason?: string }
);

export interface TableBillLine {
  id: string;
  itemId: string;
  variantId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  note: string;
}

export interface QueuedKitchenAction {
  seq: number;
  createdAt: string;
  change: KitchenAction;
  /** The order as sent; only for a "send". */
  order: KitchenOrder | null;
}

/** The status the items give an order; once served it stays served. The server has the same rule. */
export function statusOf(order: Pick<KitchenOrder, "status" | "items">): KitchenStatus {
  if (order.status === "served") return "served";
  const live = order.items.filter((item) => !item.cancelled);
  if (live.length === 0) return "cancelled";
  if (live.every((item) => item.served)) return "served";
  if (live.every((item) => item.done)) return "ready";
  return live.some((item) => item.started) ? "preparing" : "new";
}

export const isClosed = (order: Pick<KitchenOrder, "status">) =>
  order.status === "served" || order.status === "cancelled";

// --- rows ---------------------------------------------------------------------------------------

interface Row {
  id: string;
  bill_id: string;
  bill_name: string;
  order_number: number;
  paid: number;
  payload: string;
  waiting: number;
}

const COLUMNS = `id, bill_id, bill_name, order_number, paid, payload,
  EXISTS (SELECT 1 FROM kitchen_queue q WHERE q.order_id = o.id AND q.action = 'send') AS waiting`;

function fromRow(row: Row): SavedKitchenOrder {
  const rest = JSON.parse(row.payload) as Pick<KitchenOrder, "status" | "sentAt" | "items">;
  return {
    id: row.id,
    billId: row.bill_id,
    billName: row.bill_name,
    number: row.order_number,
    paid: row.paid === 1,
    waiting: row.waiting === 1,
    ...rest,
  };
}

/** Updates in place rather than replacing the row, so orders keep the order they were sent in. */
export async function putOrder(txn: WriteTxn, storeId: string, order: KitchenOrder): Promise<void> {
  const { status, sentAt, items } = order;
  await txn.runAsync(
    `INSERT INTO kitchen_orders
       (id, store_id, bill_id, bill_name, order_number, paid, closed, payload)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET bill_name = excluded.bill_name, paid = excluded.paid,
       closed = excluded.closed, payload = excluded.payload`,
    order.id,
    storeId,
    order.billId,
    order.billName,
    order.number,
    order.paid ? 1 : 0,
    isClosed(order) ? 1 : 0,
    JSON.stringify({ status, sentAt, items }),
  );
}

export async function enqueue(
  txn: WriteTxn,
  storeId: string,
  change: KitchenAction,
): Promise<void> {
  await txn.runAsync(
    `INSERT INTO kitchen_queue (store_id, order_id, bill_id, action, payload, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    storeId,
    change.orderId,
    change.billId,
    change.action,
    JSON.stringify(change),
    new Date().toISOString(),
  );
}

/** Nothing is left to do for an order that is both paid and closed. */
async function forgetFinished(txn: WriteTxn): Promise<void> {
  await txn.runAsync("DELETE FROM kitchen_orders WHERE paid = 1 AND closed = 1");
}

async function findOrder(txn: WriteTxn, orderId: string): Promise<SavedKitchenOrder | null> {
  const row = await txn.getFirstAsync<Row>(
    `SELECT ${COLUMNS} FROM kitchen_orders o WHERE id = ?`,
    orderId,
  );
  return row ? fromRow(row) : null;
}

// --- what the till does ---------------------------------------------------------------------------

/** This store's orders on this till, oldest first, and how many changes wait to be sent. */
export async function readKitchenOrders(
  storeId: string,
): Promise<{ orders: SavedKitchenOrder[]; queued: number }> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>(
    `SELECT ${COLUMNS} FROM kitchen_orders o WHERE store_id = ? ORDER BY rowid`,
    storeId,
  );
  const count = await db.getFirstAsync<{ n: number }>(
    "SELECT count(*) AS n FROM kitchen_queue WHERE store_id = ?",
    storeId,
  );
  return { orders: rows.map(fromRow), queued: count?.n ?? 0 };
}

export function saveKitchenOrder(storeId: string, order: KitchenOrder): Promise<void> {
  return writeTransaction(async (txn) => {
    await putOrder(txn, storeId, order);
    await enqueue(txn, storeId, { action: "send", orderId: order.id, billId: order.billId });
  });
}

export function saveServed(storeId: string, orderId: string): Promise<void> {
  return writeTransaction(async (txn) => {
    const order = await findOrder(txn, orderId);
    if (!order || isClosed(order)) return;
    await putOrder(txn, storeId, { ...order, status: "served" });
    await enqueue(txn, storeId, { action: "served", orderId, billId: order.billId });
    await forgetFinished(txn);
  });
}

/** One item reached the customer. The last one to do so serves the order. */
export function saveServedItem(storeId: string, orderId: string, itemId: string): Promise<void> {
  return writeTransaction(async (txn) => {
    const order = await findOrder(txn, orderId);
    if (!order || isClosed(order)) return;
    const found = order.items.find((item) => item.id === itemId);
    if (!found || found.cancelled || found.served) return;
    const items = order.items.map((item) =>
      item === found ? { ...item, started: true, done: true, served: true } : item,
    );
    await putOrder(txn, storeId, { ...order, items, status: statusOf({ ...order, items }) });
    await enqueue(txn, storeId, {
      action: "serve-items",
      orderId,
      billId: order.billId,
      itemIds: [itemId],
    });
    await forgetFinished(txn);
  });
}

/** Takes one item off an order, so it is also no longer a sent line. A served one isn't changed. */
export function saveCancelledItem(storeId: string, orderId: string, itemId: string): Promise<void> {
  return writeTransaction(async (txn) => {
    const order = await findOrder(txn, orderId);
    if (!order || isClosed(order)) return;
    if (order.items.some((item) => item.id === itemId && item.served)) return;
    const items = order.items.map((item) =>
      item.id === itemId ? { ...item, cancelled: true } : item,
    );
    await putOrder(txn, storeId, { ...order, items, status: statusOf({ ...order, items }) });
    await enqueue(txn, storeId, {
      action: "cancel",
      orderId,
      billId: order.billId,
      itemIds: [itemId],
    });
    await forgetFinished(txn);
  });
}

/**
 * The bill was thrown away: whatever the kitchen still has of it is cancelled. The bill goes in the
 * same step, so that a crash can't bring it back with its items looking as if they were never sent.
 */
export function saveVoidedBill(storeId: string, billId: string, reason?: string): Promise<void> {
  return writeTransaction(async (txn) => {
    const rows = await txn.getAllAsync<Row>(
      `SELECT ${COLUMNS} FROM kitchen_orders o WHERE bill_id = ? AND closed = 0`,
      billId,
    );
    for (const order of rows.map(fromRow)) {
      const itemIds = order.items
        .filter((item) => !item.cancelled && !item.served)
        .map((item) => item.id);
      await enqueue(txn, storeId, { action: "cancel", orderId: order.id, billId, itemIds });
    }
    await closeTableBill(txn, storeId, billId, "voided", reason);
    await txn.runAsync("DELETE FROM kitchen_orders WHERE bill_id = ?", billId);
    await txn.runAsync("DELETE FROM open_bills WHERE id = ?", billId);
  });
}

/** Tells the server that a bill from a table is finished. Does nothing for this till's own bills. */
export async function closeTableBill(
  txn: WriteTxn,
  storeId: string,
  billId: string,
  outcome: "paid" | "voided",
  reason?: string,
): Promise<void> {
  const row = await txn.getFirstAsync<{ table_version: number | null }>(
    "SELECT table_version FROM open_bills WHERE id = ?",
    billId,
  );
  if (!row?.table_version) return;
  await enqueue(txn, storeId, {
    action: "bill-close",
    orderId: null,
    billId,
    version: row.table_version,
    outcome,
    reason: reason?.trim() || undefined,
  });
}

export function saveBillName(storeId: string, billId: string, name: string): Promise<void> {
  return writeTransaction(async (txn) => {
    await txn.runAsync("UPDATE kitchen_orders SET bill_name = ? WHERE bill_id = ?", name, billId);
    await enqueue(txn, storeId, { action: "bill", orderId: null, billId, name });
  });
}

/** Part of saving a sale, like markBillPaid. Does nothing for a bill the kitchen never saw. */
export async function markKitchenPaid(
  txn: WriteTxn,
  billId: string,
  storeId: string,
): Promise<void> {
  await txn.runAsync("UPDATE kitchen_orders SET paid = 1 WHERE bill_id = ?", billId);
  await forgetFinished(txn);
  const open = await txn.getFirstAsync("SELECT 1 FROM kitchen_orders WHERE bill_id = ?", billId);
  if (open) await enqueue(txn, storeId, { action: "bill", orderId: null, billId, paid: true });
}

// --- the queue ------------------------------------------------------------------------------------

/** The next change to tell the server: strictly in the order they were made. */
export async function nextKitchenAction(storeId: string): Promise<QueuedKitchenAction | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ seq: number; payload: string; created_at: string }>(
    "SELECT seq, payload, created_at FROM kitchen_queue WHERE store_id = ? ORDER BY seq LIMIT 1",
    storeId,
  );
  if (!row) return null;
  const change = JSON.parse(row.payload) as KitchenAction;
  let order: KitchenOrder | null = null;
  if (change.action === "send") {
    const saved = await db.getFirstAsync<Row>(
      `SELECT ${COLUMNS} FROM kitchen_orders o WHERE id = ?`,
      change.orderId,
    );
    order = saved ? fromRow(saved) : null;
  }
  return { seq: row.seq, createdAt: row.created_at, change, order };
}

/** The server has it, or will never take it. */
export function finishKitchenAction(seq: number): Promise<void> {
  return writeTransaction(async (txn) => {
    await txn.runAsync("DELETE FROM kitchen_queue WHERE seq = ?", seq);
  });
}

/** The server refused the order itself: its lines are not sent after all. */
export function forgetRefusedOrder(orderId: string): Promise<void> {
  return writeTransaction(async (txn) => {
    await txn.runAsync("DELETE FROM kitchen_queue WHERE order_id = ?", orderId);
    await txn.runAsync("DELETE FROM kitchen_orders WHERE id = ?", orderId);
  });
}

/**
 * Takes over what the server says about this till's open orders. An order with a change still in the
 * queue is left alone: the till knows more than the server until that has been sent.
 */
export function applyServerOrders(storeId: string, orders: KitchenOrder[]): Promise<void> {
  return writeTransaction(async (txn) => {
    const waiting = await txn.getAllAsync<{ order_id: string | null; bill_id: string }>(
      "SELECT order_id, bill_id FROM kitchen_queue WHERE store_id = ?",
      storeId,
    );
    const busy = new Set(waiting.flatMap((row) => [row.order_id ?? "", row.bill_id]));
    const isBusy = (order: KitchenOrder) => busy.has(order.id) || busy.has(order.billId);

    for (const order of orders) if (!isBusy(order)) await putOrder(txn, storeId, order);

    // Open here but not on the server's list: it was closed there (docs/kitchen-orders.md).
    const rows = await txn.getAllAsync<Row>(
      `SELECT ${COLUMNS} FROM kitchen_orders o WHERE store_id = ? AND closed = 0`,
      storeId,
    );
    const listed = new Set(orders.map((order) => order.id));
    for (const order of rows.map(fromRow)) {
      if (listed.has(order.id) || isBusy(order)) continue;
      await putOrder(txn, storeId, { ...order, status: "served" });
    }
    await forgetFinished(txn);
  });
}
