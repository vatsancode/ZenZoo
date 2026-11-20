/**
 * The till's own database (SQLite, on the tablet). Everything the till needs to keep selling with
 * no connection lives here, and sales wait in the outbox until the server confirms them.
 * Screens never open the database themselves - they go through these functions.
 */
export { getDb, runMigrations, type Db } from "./database";
export { LATEST_SCHEMA_VERSION } from "./migrations";
export { formatReceiptNumber, takeReceiptNumber } from "./receiptCounter";
export {
  markNeedsReview,
  markRetryLater,
  markUploaded,
  outboxCounts,
  saveSaleOffline,
  takeBatch,
  type OutboxCounts,
  type OutboxRow,
  type OutboxStatus,
} from "./outbox";
