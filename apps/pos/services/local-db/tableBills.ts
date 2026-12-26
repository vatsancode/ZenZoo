import { getDb, writeTransaction } from "./database";
import {
  enqueue,
  markKitchenPaid,
  putOrder,
  type KitchenOrder,
  type TableBillLine,
} from "./kitchenOrders";

/**
 * Bills between the table tablets and the counter till, on this tablet (docs/table-orders.md). Every
 * step moves a bill and queues what the server must hear in ONE transaction, so a crash can neither
 * lose a bill nor leave it in two places.
 */

/** `returned` and `taken`: with its table again, but this tablet hasn't picked it up yet. */
export type SentStatus = "waiting" | "open" | "returned" | "taken";

export interface SentBill {
  id: string;
  version: number;
  status: SentStatus;
  /** The till that has it open. */
  counterName: string | null;
  /** The whole bill; only billing knows what is in it. */
  payload: string;
  /** The server doesn't have it yet, as far as this tablet knows. */
  pending: boolean;
}

/** What the server needs to know of a bill. */
export interface BillToSend {
  id: string;
  version: number;
  name: string;
  lines: TableBillLine[];
}

// --- on a table tablet ------------------------------------------------------------------------------

export async function readSentBills(storeId: string): Promise<SentBill[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: string;
    version: number;
    status: SentStatus;
    counter_name: string | null;
    payload: string;
    pending: number;
  }>(
    `SELECT id, version, status, counter_name, payload,
            EXISTS (SELECT 1 FROM kitchen_queue q
                     WHERE q.bill_id = b.id AND q.action = 'bill-send') AS pending
       FROM sent_bills b WHERE store_id = ? ORDER BY rowid`,
    storeId,
  );
  return rows.map(({ counter_name, pending, ...row }) => ({
    ...row,
    counterName: counter_name,
    pending: pending === 1,
  }));
}

export function saveSentBill(storeId: string, bill: BillToSend, payload: string): Promise<void> {
  const { id, version, name, lines } = bill;
  return writeTransaction(async (txn) => {
    await txn.runAsync(
      `INSERT OR REPLACE INTO sent_bills (id, store_id, version, status, counter_name, payload)
       VALUES (?, ?, ?, 'waiting', NULL, ?)`,
      id,
      storeId,
      version,
      payload,
    );
    await txn.runAsync("DELETE FROM open_bills WHERE id = ?", id);
    await enqueue(txn, storeId, {
      action: "bill-send",
      orderId: null,
      billId: id,
      version,
      name,
      lines,
    });
  });
}

const UNSEND = "DELETE FROM kitchen_queue WHERE bill_id = ? AND action = 'bill-send'";

/** The bill is this tablet's again, to change it and send it once more. */
export function saveTakenBack(storeId: string, billId: string, payload: string): Promise<void> {
  return writeTransaction(async (txn) => {
    await txn.runAsync(UNSEND, billId);
    await txn.runAsync("DELETE FROM sent_bills WHERE id = ?", billId);
    await txn.runAsync(
      `INSERT INTO open_bills (id, store_id, payload) VALUES (?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET payload = excluded.payload`,
      billId,
      storeId,
      payload,
    );
  });
}

/**
 * The counter typed the bill in and was paid, because this tablet couldn't send it. The server is
 * told to forget it: the copy sent from here may have arrived after all.
 */
export function saveChargedByHand(storeId: string, billId: string, version: number): Promise<void> {
  return writeTransaction(async (txn) => {
    await txn.runAsync(UNSEND, billId);
    await txn.runAsync("DELETE FROM sent_bills WHERE id = ?", billId);
    await enqueue(txn, storeId, { action: "bill-take-back", orderId: null, billId, version });
    await markKitchenPaid(txn, billId, storeId);
  });
}

export type SentBillNews =
  | { id: string; status: SentStatus; counterName: string | null }
  /** Paid or voided at the counter, or not this tablet's any more. */
  | { id: string; status: "gone" };

export function applySentBillNews(news: SentBillNews[]): Promise<void> {
  return writeTransaction(async (txn) => {
    for (const bill of news) {
      if (bill.status === "gone") {
        await txn.runAsync("DELETE FROM sent_bills WHERE id = ?", bill.id);
      } else {
        await txn.runAsync(
          "UPDATE sent_bills SET status = ?, counter_name = ? WHERE id = ?",
          bill.status,
          bill.counterName,
          bill.id,
        );
      }
    }
  });
}

// --- on a till --------------------------------------------------------------------------------------

/** A table's bill this till may now charge, with what the kitchen has of it. */
export function saveOpenedBill(
  storeId: string,
  bill: { id: string; version: number; payload: string },
  orders: KitchenOrder[],
): Promise<void> {
  return writeTransaction(async (txn) => {
    // Opened before, and the answer was lost or the app closed: what is here is kept.
    await txn.runAsync(
      `INSERT INTO open_bills (id, store_id, payload, table_version) VALUES (?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET table_version = excluded.table_version`,
      bill.id,
      storeId,
      bill.payload,
      bill.version,
    );
    for (const order of orders) await putOrder(txn, storeId, order);
  });
}

/** Given back to its table. The till must not be able to charge it from this moment. */
export function saveGivenBack(storeId: string, bill: BillToSend): Promise<void> {
  const { id, version, name, lines } = bill;
  return writeTransaction(async (txn) => {
    await enqueue(txn, storeId, {
      action: "bill-back",
      orderId: null,
      billId: id,
      version,
      name,
      lines,
    });
    await txn.runAsync("DELETE FROM kitchen_orders WHERE bill_id = ?", id);
    await txn.runAsync("DELETE FROM open_bills WHERE id = ?", id);
  });
}

/** The tables' bills on this till: those open here, and those the server hasn't heard the end of. */
export async function readTillTableBills(
  storeId: string,
): Promise<{ open: string[]; finishing: string[] }> {
  const db = await getDb();
  const open = await db.getAllAsync<{ id: string }>(
    "SELECT id FROM open_bills WHERE store_id = ? AND table_version IS NOT NULL AND paid = 0",
    storeId,
  );
  const finishing = await db.getAllAsync<{ bill_id: string }>(
    `SELECT DISTINCT bill_id FROM kitchen_queue
      WHERE store_id = ? AND action IN ('bill-back', 'bill-close')`,
    storeId,
  );
  return { open: open.map((row) => row.id), finishing: finishing.map((row) => row.bill_id) };
}

/** Another till has these now (this one was switched off meanwhile). Returns those it really had. */
export async function dropLostBills(billIds: string[]): Promise<string[]> {
  const dropped: string[] = [];
  await writeTransaction(async (txn) => {
    for (const id of billIds) {
      const gone = await txn.runAsync("DELETE FROM open_bills WHERE id = ? AND paid = 0", id);
      if (gone.changes === 0) continue;
      await txn.runAsync("DELETE FROM kitchen_orders WHERE bill_id = ?", id);
      dropped.push(id);
    }
  });
  return dropped;
}

/** A till sends no bills to a counter: these are left from when it was a table tablet. */
export function forgetSentBills(storeId: string): Promise<void> {
  return writeTransaction(async (txn) => {
    await txn.runAsync(
      `DELETE FROM sent_bills WHERE store_id = ?
          AND id NOT IN (SELECT bill_id FROM kitchen_queue WHERE action = 'bill-send')`,
      storeId,
    );
  });
}
