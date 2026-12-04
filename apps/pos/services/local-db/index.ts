/**
 * The till's own database (SQLite, on the tablet). Everything the till needs to keep selling with
 * no connection lives here, and sales wait in the outbox until the server confirms them.
 * Screens never open the database themselves - they go through these functions.
 */
export {
  getDb,
  runMigrations,
  writeOne,
  writeTransaction,
  type Db,
  type WriteTxn,
} from "./database";
export { LATEST_SCHEMA_VERSION } from "./migrations";
export {
  forgetReceiptPrefix,
  formatReceiptNumber,
  getReceiptPrefix,
  saveReceiptPrefix,
  takeReceiptNumber,
} from "./receiptCounter";
export {
  applyOutcomes,
  backfillStoreIds,
  byteLength,
  findSavedSale,
  listUnsent,
  makeAllDue,
  nextDueAt,
  queueSummary,
  releaseBatch,
  saveSaleOffline,
  salesVersion,
  sendAgain,
  subscribeSales,
  takeBatch,
  type ProblemKind,
  type QueueSummary,
  type QueuedSale,
  type SaleOutcome,
  type SaleStatus,
  type SavableSale,
  type UnsentSale,
} from "./outbox";
export {
  KEEP_DAYS,
  getHistorySale,
  historyMethods,
  historyTotals,
  listHistory,
  prepareHistory,
  type HistoryFilters,
  type HistoryRow,
  type HistorySale,
  type HistoryStatus,
  type HistoryTotals,
  type UploadFilter,
} from "./salesHistory";
export { readDeviceSetting, saveDeviceSetting } from "./deviceSettings";
