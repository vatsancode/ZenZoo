import { getDb, writeOne, writeTransaction } from "./database";
import { closeTableBill, markKitchenPaid } from "./kitchenOrders";
import { markBillPaid } from "./openBills";
import { takeReceiptNumber } from "./receiptCounter";
import { writeSaleColumns } from "./salesHistory";

/**
 * The sales the till has made and what has become of them (docs/pos-step-c-logic.md).
 *
 * - `local_sales` is the till's history: every sale, kept for good. Its status is what the cashier
 *   sees: waiting, uploaded, or needs attention.
 * - `outbox` is only the upload queue: a row stays until the server has the sale (or, for a sale
 *   the server holds, until it says so). Its status is the uploader's own: pending, sending, or
 *   needs_review (the server refused it; kept, and sent again only when the cashier asks).
 *
 * Everything that changes both goes through ONE local transaction.
 */

export type OutboxStatus = "pending" | "sending" | "needs_review";
export type SaleStatus = "waiting" | "uploaded" | "needs_review";

/** Why a sale needs attention. Only a refused one can be sent again. */
export type ProblemKind = "rejected" | "held" | "too_large" | "unreadable";

/** What saving needs to know about a sale; the rest of it is kept as it is. */
export interface SavableSale {
  id: string;
  storeId: string;
  receiptNumber: string;
  soldAt: string;
  total: number;
}

// --- telling screens the queue changed ----------------------------------------------------------

type Listener = () => void;
const listeners = new Set<Listener>();
let version = 0;

export function subscribeSales(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Changes whenever a sale is saved or its state changes. */
export function salesVersion(): number {
  return version;
}

function changed(): void {
  version += 1;
  listeners.forEach((listener) => listener());
}

// --- saving -------------------------------------------------------------------------------------

/**
 * Saves a sale on the till: takes the next receipt number, adds the sale to the till's history and
 * queues it for upload, all in ONE local transaction - so there is never a receipt number without a
 * sale, or a sale that will not be uploaded. `build` gets the receipt number and returns the whole
 * sale. Saving an id that is already saved changes nothing and returns that sale, so a retry can
 * never make a second one. The open bill it was made from is closed with it. Nothing here touches
 * the network.
 */
export async function saveSaleOffline<T extends SavableSale>(input: {
  id: string;
  prefix: string;
  build: (receiptNumber: string) => T;
  openBillId?: string;
}): Promise<T> {
  let saved: T | undefined;
  let added = false;
  await writeTransaction(async (txn) => {
    const existing = await txn.getFirstAsync<{ payload: string }>(
      "SELECT payload FROM local_sales WHERE id = ?",
      input.id,
    );
    if (existing) {
      saved = JSON.parse(existing.payload) as T;
      return;
    }
    const sale = input.build(await takeReceiptNumber(txn, input.prefix));
    const payload = JSON.stringify(sale);
    await txn.runAsync(
      `INSERT INTO local_sales (id, receipt_number, sold_at, total_paise, payload)
       VALUES (?, ?, ?, ?, ?)`,
      input.id,
      sale.receiptNumber,
      sale.soldAt,
      sale.total,
      payload,
    );
    await writeSaleColumns(txn, input.id, payload);
    await txn.runAsync(
      `INSERT INTO outbox (id, receipt_number, payload, occurred_at, created_at, store_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      input.id,
      sale.receiptNumber,
      payload,
      sale.soldAt,
      new Date().toISOString(),
      sale.storeId,
    );
    if (input.openBillId) {
      await markBillPaid(txn, input.openBillId, sale.storeId);
      await markKitchenPaid(txn, input.openBillId, sale.storeId);
      await closeTableBill(txn, sale.storeId, input.openBillId, "paid");
    }
    saved = sale;
    added = true;
  });
  if (!saved) throw new Error("The sale was not saved.");
  if (added) changed();
  return saved;
}

/** A sale saved on this till, or null. */
export async function findSavedSale<T extends SavableSale>(id: string): Promise<T | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ payload: string }>(
    "SELECT payload FROM local_sales WHERE id = ?",
    id,
  );
  return row ? (JSON.parse(row.payload) as T) : null;
}

// --- the upload queue ---------------------------------------------------------------------------

export interface QueuedSale {
  id: string;
  payload: string;
  /** How many times it has been taken for an upload, this one included. */
  attempts: number;
}

/** The bytes a string takes as UTF-8, which is what the upload limit counts. */
export function byteLength(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

/** A waiting time more than this far ahead can only come from a clock that was set back. */
const MAX_WAIT_MS = 5 * 60 * 1000;

/**
 * Sales saved before the store was recorded with them (step A) are given it from their payload, so
 * a till moved to another store never sends them as that store's.
 */
export async function backfillStoreIds(): Promise<void> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: string; payload: string }>(
    "SELECT id, payload FROM outbox WHERE store_id IS NULL",
  );
  for (const row of rows) {
    let storeId = "";
    try {
      storeId = String((JSON.parse(row.payload) as { storeId?: unknown }).storeId ?? "");
    } catch {
      // Unreadable: left without a store, so it is never sent.
    }
    if (storeId) await writeOne("UPDATE outbox SET store_id = ? WHERE id = ?", storeId, row.id);
  }
}

/**
 * The next sales to upload: oldest first (the order they happened), only this store's, only those
 * whose waiting time is over, at most `limit` sales and about `maxBytes` (a larger one goes alone).
 * They are marked "sending". Anything left "sending" by a crash or a lost reply is put back first -
 * only one upload runs at a time, so nothing else can be sending.
 */
export async function takeBatch(input: {
  storeId: string;
  limit: number;
  maxBytes: number;
}): Promise<QueuedSale[]> {
  const now = Date.now();
  let taken: QueuedSale[] = [];
  await writeTransaction(async (txn) => {
    await txn.runAsync("UPDATE outbox SET status = 'pending' WHERE status = 'sending'");
    const rows = await txn.getAllAsync<QueuedSale>(
      `SELECT id, payload, attempts FROM outbox
        WHERE status = 'pending' AND store_id = ?
          AND (next_attempt_at IS NULL OR next_attempt_at <= ? OR next_attempt_at > ?)
        ORDER BY occurred_at ASC, created_at ASC, id ASC
        LIMIT ?`,
      input.storeId,
      new Date(now).toISOString(),
      new Date(now + MAX_WAIT_MS).toISOString(),
      input.limit,
    );
    let bytes = 0;
    for (const row of rows) {
      const size = byteLength(row.payload);
      if (taken.length > 0 && bytes + size > input.maxBytes) break;
      bytes += size;
      taken.push(row);
    }
    for (const row of taken) {
      await txn.runAsync(
        "UPDATE outbox SET status = 'sending', attempts = attempts + 1 WHERE id = ?",
        row.id,
      );
    }
    taken = taken.map((row) => ({ ...row, attempts: row.attempts + 1 }));
  });
  return taken;
}

/** The request did not get an answer: these go back to waiting, as they were. */
export async function releaseBatch(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await writeTransaction(async (txn) => {
    for (const id of ids) {
      await txn.runAsync(
        "UPDATE outbox SET status = 'pending' WHERE id = ? AND status = 'sending'",
        id,
      );
    }
  });
}

/** What became of one sale in an upload. */
export type SaleOutcome =
  | { id: string; kind: "uploaded"; number: string; flags: string[] }
  | { id: string; kind: ProblemKind; reason: string }
  | { id: string; kind: "retry"; retryAt: string };

/**
 * Applies the answers for a batch in ONE local transaction, so the queue and the history never
 * disagree. A sale the server saved leaves the queue; one it holds leaves it too (the server has a
 * copy) but needs attention; one it refused stays, marked, and is not sent again by itself.
 */
export async function applyOutcomes(outcomes: SaleOutcome[]): Promise<void> {
  if (outcomes.length === 0) return;
  await writeTransaction(async (txn) => {
    for (const outcome of outcomes) {
      if (outcome.kind === "uploaded") {
        await txn.runAsync("DELETE FROM outbox WHERE id = ?", outcome.id);
        await txn.runAsync(
          `UPDATE local_sales SET status = 'uploaded', server_number = ?, server_flags = ?,
             problem = NULL, problem_kind = NULL WHERE id = ?`,
          outcome.number,
          JSON.stringify(outcome.flags),
          outcome.id,
        );
      } else if (outcome.kind === "retry") {
        await txn.runAsync(
          "UPDATE outbox SET status = 'pending', next_attempt_at = ? WHERE id = ?",
          outcome.retryAt,
          outcome.id,
        );
      } else {
        // A held sale is on the server already: nothing is left to send.
        if (outcome.kind === "held") {
          await txn.runAsync("DELETE FROM outbox WHERE id = ?", outcome.id);
        } else {
          await txn.runAsync(
            "UPDATE outbox SET status = 'needs_review', last_error = ? WHERE id = ?",
            outcome.reason,
            outcome.id,
          );
        }
        await txn.runAsync(
          "UPDATE local_sales SET status = 'needs_review', problem = ?, problem_kind = ? WHERE id = ?",
          outcome.reason,
          outcome.kind,
          outcome.id,
        );
      }
    }
  });
  changed();
}

/** "Send again" on a refused sale. Returns false for any other sale. */
export async function sendAgain(id: string): Promise<boolean> {
  let queued = false;
  await writeTransaction(async (txn) => {
    const row = await txn.getFirstAsync<{ id: string }>(
      `SELECT o.id FROM outbox o JOIN local_sales s ON s.id = o.id
        WHERE o.id = ? AND o.status = 'needs_review' AND s.problem_kind = 'rejected'`,
      id,
    );
    if (!row) return;
    await txn.runAsync(
      "UPDATE outbox SET status = 'pending', attempts = 0, next_attempt_at = NULL, last_error = NULL WHERE id = ?",
      id,
    );
    await txn.runAsync(
      "UPDATE local_sales SET status = 'waiting', problem = NULL, problem_kind = NULL WHERE id = ?",
      id,
    );
    queued = true;
  });
  if (queued) changed();
  return queued;
}

/** "Send now": every waiting sale is due again, whatever its waiting time was. */
export async function makeAllDue(): Promise<void> {
  await writeOne("UPDATE outbox SET next_attempt_at = NULL WHERE status = 'pending'");
  changed();
}

/** When the next waiting sale of this store is due (ms since 1970), or null if none is waiting. */
export async function nextDueAt(storeId: string): Promise<number | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ due: string | null; n: number }>(
    `SELECT MIN(COALESCE(next_attempt_at, '')) AS due, COUNT(*) AS n FROM outbox
      WHERE status = 'pending' AND store_id = ?`,
    storeId,
  );
  if (!row || row.n === 0) return null;
  const due = row.due ? Date.parse(row.due) : 0;
  const now = Date.now();
  // A time far ahead is a clock that was set back: those sales are due now.
  return Number.isNaN(due) || due > now + MAX_WAIT_MS ? 0 : due;
}

// --- what the cashier sees ----------------------------------------------------------------------

export interface QueueSummary {
  /** Waiting to upload, this store's and any other store's. */
  waiting: number;
  needsAttention: number;
}

export async function queueSummary(): Promise<QueueSummary> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ status: SaleStatus; n: number }>(
    "SELECT status, COUNT(*) AS n FROM local_sales WHERE status <> 'uploaded' GROUP BY status",
  );
  const count = (status: SaleStatus) => rows.find((row) => row.status === status)?.n ?? 0;
  return { waiting: count("waiting"), needsAttention: count("needs_review") };
}

export interface UnsentSale {
  id: string;
  receiptNumber: string;
  soldAt: string;
  total: number;
  status: Exclude<SaleStatus, "uploaded">;
  problem: string | null;
  problemKind: ProblemKind | null;
  /** When it will be tried again, if it is waiting on a timer. */
  nextAttemptAt: string | null;
  /** True when the till has since been paired to another store: it can't be sent from here. */
  otherStore: boolean;
}

/** Everything not yet uploaded, oldest first. */
export async function listUnsent(storeId: string | null): Promise<UnsentSale[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: string;
    receipt_number: string;
    sold_at: string;
    total_paise: number;
    status: Exclude<SaleStatus, "uploaded">;
    problem: string | null;
    problem_kind: ProblemKind | null;
    next_attempt_at: string | null;
    store_id: string | null;
  }>(
    `SELECT s.id, s.receipt_number, s.sold_at, s.total_paise, s.status, s.problem, s.problem_kind,
            o.next_attempt_at, o.store_id
       FROM local_sales s LEFT JOIN outbox o ON o.id = s.id
      WHERE s.status <> 'uploaded'
      ORDER BY s.sold_at ASC, s.id ASC`,
  );
  const now = Date.now();
  return rows.map((row) => {
    const at = row.next_attempt_at ? Date.parse(row.next_attempt_at) : NaN;
    return {
      id: row.id,
      receiptNumber: row.receipt_number,
      soldAt: row.sold_at,
      total: row.total_paise,
      status: row.status,
      problem: row.problem,
      problemKind: row.problem_kind,
      nextAttemptAt: at > now && at <= now + MAX_WAIT_MS ? row.next_attempt_at : null,
      otherStore: row.status === "waiting" && !!row.store_id && row.store_id !== storeId,
    };
  });
}
