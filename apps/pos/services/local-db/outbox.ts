import { getDb } from "./database";
import { takeReceiptNumber } from "./receiptCounter";

export type OutboxStatus = "pending" | "sending" | "needs_review";

export interface OutboxRow {
  id: string;
  receipt_number: string;
  payload: string;
  status: OutboxStatus;
  attempts: number;
  last_error: string | null;
  occurred_at: string;
  created_at: string;
  next_attempt_at: string | null;
}

export interface OutboxCounts {
  pending: number;
  sending: number;
  needsReview: number;
}

/**
 * Saves a sale on the till: takes the next receipt number and queues the sale for upload in ONE
 * local transaction, so there is never a printed receipt number without a queued sale, or the
 * other way round. `build` gets the receipt number and returns the whole sale as it will be
 * uploaded (it must include the sale's own `id`). Nothing here touches the network.
 */
export async function saveSaleOffline<T extends { id: string }>(input: {
  prefix: string;
  occurredAt?: Date;
  build: (receiptNumber: string) => T;
}): Promise<{ sale: T; receiptNumber: string }> {
  const db = await getDb();
  const now = new Date();
  const occurredAt = (input.occurredAt ?? now).toISOString();
  let saved: { sale: T; receiptNumber: string } | undefined;
  await db.withExclusiveTransactionAsync(async (txn) => {
    const receiptNumber = await takeReceiptNumber(txn, input.prefix);
    const sale = input.build(receiptNumber);
    await txn.runAsync(
      `INSERT INTO outbox (id, receipt_number, payload, occurred_at, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      sale.id,
      receiptNumber,
      JSON.stringify(sale),
      occurredAt,
      now.toISOString(),
    );
    saved = { sale, receiptNumber };
  });
  if (!saved) throw new Error("The sale was not saved.");
  return saved;
}

/**
 * The next sales to upload, oldest first (the order they happened). Marks them "sending" so a
 * second worker can't pick the same ones. Sales stuck "sending" from a crash are put back first.
 */
export async function takeBatch(limit: number): Promise<OutboxRow[]> {
  const db = await getDb();
  const nowIso = new Date().toISOString();
  let taken: OutboxRow[] = [];
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync("UPDATE outbox SET status = 'pending' WHERE status = 'sending'");
    const rows = await txn.getAllAsync<OutboxRow>(
      `SELECT * FROM outbox
        WHERE status = 'pending' AND (next_attempt_at IS NULL OR next_attempt_at <= ?)
        ORDER BY occurred_at ASC, created_at ASC
        LIMIT ?`,
      nowIso,
      limit,
    );
    for (const row of rows) {
      await txn.runAsync(
        "UPDATE outbox SET status = 'sending', attempts = attempts + 1 WHERE id = ?",
        row.id,
      );
    }
    taken = rows;
  });
  return taken;
}

/** The server has the sale (saved, or already saved earlier): it can leave the queue. */
export async function markUploaded(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (txn) => {
    for (const id of ids) await txn.runAsync("DELETE FROM outbox WHERE id = ?", id);
  });
}

/** The request failed (no connection, server busy): try again after a delay, sale stays queued. */
export async function markRetryLater(ids: string[], retryAfterMs: number): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDb();
  const next = new Date(Date.now() + retryAfterMs).toISOString();
  await db.withExclusiveTransactionAsync(async (txn) => {
    for (const id of ids) {
      await txn.runAsync(
        "UPDATE outbox SET status = 'pending', next_attempt_at = ? WHERE id = ?",
        next,
        id,
      );
    }
  });
}

/** The server refused this sale. It is kept (never dropped) for a manager to sort out. */
export async function markNeedsReview(id: string, reason: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    "UPDATE outbox SET status = 'needs_review', last_error = ? WHERE id = ?",
    reason,
    id,
  );
}

export async function outboxCounts(): Promise<OutboxCounts> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ status: OutboxStatus; n: number }>(
    "SELECT status, COUNT(*) AS n FROM outbox GROUP BY status",
  );
  const count = (status: OutboxStatus) => rows.find((row) => row.status === status)?.n ?? 0;
  return {
    pending: count("pending"),
    sending: count("sending"),
    needsReview: count("needs_review"),
  };
}
