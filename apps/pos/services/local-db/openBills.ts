import { writeTransaction, type WriteTxn } from "./database";

/**
 * Bills that are open on this till, kept until they are paid or voided. `payload` is the whole bill;
 * only billing knows what is in it. A paid bill is marked in the same transaction that saves its
 * sale, so a crash in between can't bring it back to be charged again.
 */

const ACTIVE_KEY = "active_open_bill";

export interface StoredBill {
  id: string;
  payload: string;
}

/** This store's open bills in the order they were opened, and the one that was on screen. */
export async function readOpenBills(
  storeId: string,
): Promise<{ bills: StoredBill[]; activeId: string | null }> {
  let bills: StoredBill[] = [];
  let activeId: string | null = null;
  // Read in turn with the writes, so a change still being saved is never missed.
  await writeTransaction(async (txn) => {
    await txn.runAsync("DELETE FROM open_bills WHERE paid = 1");
    // Sent to the counter, or given back to its table, just before the app closed: a last write of
    // the bill may have come after that.
    await txn.runAsync(
      `DELETE FROM open_bills WHERE id IN (SELECT id FROM sent_bills)
          OR id IN (SELECT bill_id FROM kitchen_queue WHERE action IN ('bill-back', 'bill-close'))`,
    );
    bills = await txn.getAllAsync<StoredBill>(
      "SELECT id, payload FROM open_bills WHERE store_id = ? ORDER BY rowid",
      storeId,
    );
    const row = await txn.getFirstAsync<{ value: string }>(
      "SELECT value FROM meta WHERE key = ?",
      ACTIVE_KEY,
    );
    activeId = row?.value ?? null;
  });
  return { bills, activeId };
}

export function writeOpenBills(input: {
  storeId: string;
  changed: StoredBill[];
  removedIds: string[];
  activeId: string;
}): Promise<void> {
  return writeTransaction(async (txn) => {
    for (const bill of input.changed) {
      // A change that was waiting while the bill was paid must not open it again.
      await txn.runAsync(
        `INSERT INTO open_bills (id, store_id, payload) VALUES (?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET payload = excluded.payload WHERE paid = 0`,
        bill.id,
        input.storeId,
        bill.payload,
      );
    }
    for (const id of input.removedIds) {
      await txn.runAsync("DELETE FROM open_bills WHERE id = ?", id);
    }
    await txn.runAsync(
      "INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)",
      ACTIVE_KEY,
      input.activeId,
    );
  });
}

/** Part of saving a sale: its bill is closed together with it. */
export async function markBillPaid(txn: WriteTxn, id: string, storeId: string): Promise<void> {
  await txn.runAsync(
    `INSERT INTO open_bills (id, store_id, payload, paid) VALUES (?, ?, '', 1)
     ON CONFLICT (id) DO UPDATE SET paid = 1`,
    id,
    storeId,
  );
}
