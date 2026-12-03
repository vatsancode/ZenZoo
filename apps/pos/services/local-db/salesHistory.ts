import { getDb, writeOne, writeTransaction, type WriteTxn } from "./database";

/**
 * The till's own sales, for the Sales screen (docs/pos-step-d-logic.md). Read from `local_sales`,
 * the copy that was printed and uploaded, so it works with no connection. The columns the list
 * searches, filters and adds up are taken from each sale's saved copy when it is saved.
 */

/** How long an uploaded sale stays on the tablet. The server keeps it for good. */
export const KEEP_DAYS = 90;

/** The figures the list needs, taken from a sale's saved copy. Null when the copy can't be read. */
export interface SaleColumns {
  customer_name: string | null;
  search_text: string;
  method_names: string;
  cash_paise: number;
  discount_paise: number;
  units: number;
  store_id: string | null;
}

const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);
const str = (value: unknown) => (typeof value === "string" ? value : "");

/** Method names are kept as "|UPI|Cash|", so one method can be matched exactly. */
const joinNames = (names: string[]) =>
  names.length === 0 ? "" : `|${names.map((name) => name.replace(/\|/g, "/")).join("|")}|`;

export function describeSale(payload: string): SaleColumns | null {
  let sale: Record<string, unknown>;
  try {
    sale = JSON.parse(payload) as Record<string, unknown>;
    if (typeof sale !== "object" || sale === null) return null;
  } catch {
    return null;
  }
  const lines = Array.isArray(sale.lines) ? (sale.lines as Record<string, unknown>[]) : [];
  const payments = Array.isArray(sale.payments) ? (sale.payments as Record<string, unknown>[]) : [];
  const customer = (sale.customer ?? null) as Record<string, unknown> | null;
  const customerName = customer ? str(customer.name) || null : null;
  const names = [...new Set(payments.map((payment) => str(payment.name)).filter(Boolean))];
  return {
    customer_name: customerName,
    search_text: [
      str(sale.receiptNumber),
      customerName ?? "",
      ...lines.map((line) => str(line.name)),
    ]
      .join(" ")
      .toLowerCase(),
    method_names: joinNames(names),
    cash_paise: payments
      .filter((payment) => payment.code === "CASH")
      .reduce((sum, payment) => sum + num(payment.amount), 0),
    discount_paise: Math.max(num(sale.subtotal) - num(sale.total), 0),
    units: lines.reduce((sum, line) => sum + num(line.quantity), 0),
    store_id: str(sale.storeId) || null,
  };
}

const COLUMN_NAMES = [
  "customer_name",
  "search_text",
  "method_names",
  "cash_paise",
  "discount_paise",
  "units",
  "store_id",
] as const;

/** Fills the list's columns for one sale, inside the caller's transaction. */
export async function writeSaleColumns(txn: WriteTxn, id: string, payload: string): Promise<void> {
  const columns = describeSale(payload);
  if (!columns) {
    // Can't be read: listed by number and total only, never matched by a search.
    await txn.runAsync(
      "UPDATE local_sales SET search_text = '', method_names = '', units = NULL WHERE id = ?",
      id,
    );
    return;
  }
  await txn.runAsync(
    `UPDATE local_sales SET ${COLUMN_NAMES.map((name) => `${name} = ?`).join(", ")} WHERE id = ?`,
    ...COLUMN_NAMES.map((name) => columns[name]),
    id,
  );
}

/**
 * Sales saved before these columns existed get them from their saved copy. Done in groups, so a
 * tablet with years of sales isn't held up for long.
 */
export async function backfillHistory(): Promise<number> {
  const db = await getDb();
  let done = 0;
  for (;;) {
    const rows = await db.getAllAsync<{ id: string; payload: string }>(
      "SELECT id, payload FROM local_sales WHERE search_text IS NULL LIMIT 200",
    );
    if (rows.length === 0) return done;
    await writeTransaction(async (txn) => {
      for (const row of rows) await writeSaleColumns(txn, row.id, row.payload);
    });
    done += rows.length;
  }
}

/**
 * Removes uploaded sales older than KEEP_DAYS, at most once a day. A sale that is waiting or needs
 * attention is never removed, however old.
 */
export async function cleanupHistory(now = new Date()): Promise<number> {
  const db = await getDb();
  const today = now.toISOString().slice(0, 10);
  const last = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM meta WHERE key = 'history_cleaned_on'",
  );
  if (last?.value === today) return 0;
  const cutoff = new Date(now.getTime() - KEEP_DAYS * 24 * 60 * 60 * 1000).toISOString();
  let removed = 0;
  await writeTransaction(async (txn) => {
    const result = await txn.runAsync(
      `DELETE FROM local_sales
        WHERE status = 'uploaded' AND sold_at < ?
          AND NOT EXISTS (SELECT 1 FROM outbox o WHERE o.id = local_sales.id)`,
      cutoff,
    );
    removed = result.changes;
    await txn.runAsync(
      "INSERT OR REPLACE INTO meta (key, value) VALUES ('history_cleaned_on', ?)",
      today,
    );
  });
  return removed;
}

/** Run once when the app starts. */
export async function prepareHistory(): Promise<void> {
  await backfillHistory();
  await cleanupHistory();
}

// --- reading -------------------------------------------------------------------------------------

export type UploadFilter = "all" | "waiting" | "needs_review" | "uploaded";

export interface HistoryFilters {
  /** Local days, YYYY-MM-DD, or "" for no limit on that side. */
  from: string;
  to: string;
  search: string;
  /** Payment method names; empty means every method. */
  methods: string[];
  upload: UploadFilter;
}

/** Midnight at the start of a local day, as the UTC time sales are saved with. */
export function startOfDay(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year ?? 1970, (month ?? 1) - 1, date ?? 1).toISOString();
}

function nextDay(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year ?? 1970, (month ?? 1) - 1, (date ?? 1) + 1).toISOString();
}

const likeText = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;

function where(filters: HistoryFilters): { sql: string; args: (string | number)[] } {
  const parts: string[] = [];
  const args: (string | number)[] = [];
  if (filters.from) {
    parts.push("sold_at >= ?");
    args.push(startOfDay(filters.from));
  }
  if (filters.to) {
    parts.push("sold_at < ?");
    args.push(nextDay(filters.to));
  }
  const search = filters.search.trim().toLowerCase();
  if (search) {
    parts.push("(search_text LIKE ? ESCAPE '\\' OR lower(server_number) LIKE ? ESCAPE '\\')");
    args.push(likeText(search), likeText(search));
  }
  if (filters.methods.length > 0) {
    parts.push(`(${filters.methods.map(() => "method_names LIKE ? ESCAPE '\\'").join(" OR ")})`);
    for (const name of filters.methods) args.push(likeText(`|${name.replace(/\|/g, "/")}|`));
  }
  if (filters.upload !== "all") {
    parts.push("status = ?");
    args.push(filters.upload);
  }
  return { sql: parts.length ? `WHERE ${parts.join(" AND ")}` : "", args };
}

export type HistoryStatus = "waiting" | "uploaded" | "needs_review";

export interface HistoryRow {
  id: string;
  receiptNumber: string;
  /** The number the server saved it under, when that differs from the printed one. */
  serverNumber: string | null;
  soldAt: string;
  customerName: string | null;
  /** Null when the saved copy can't be read. */
  units: number | null;
  methods: string[];
  total: number;
  discount: number;
  status: HistoryStatus;
  storeId: string | null;
}

interface Row {
  id: string;
  receipt_number: string;
  server_number: string | null;
  sold_at: string;
  customer_name: string | null;
  units: number | null;
  method_names: string | null;
  total_paise: number;
  discount_paise: number | null;
  status: HistoryStatus;
  store_id: string | null;
}

const toRow = (row: Row): HistoryRow => ({
  id: row.id,
  receiptNumber: row.receipt_number,
  serverNumber:
    row.server_number && row.server_number !== row.receipt_number ? row.server_number : null,
  soldAt: row.sold_at,
  customerName: row.customer_name,
  units: row.units,
  methods: (row.method_names ?? "").split("|").filter(Boolean),
  total: row.total_paise,
  discount: row.discount_paise ?? 0,
  status: row.status,
  storeId: row.store_id,
});

/** One page of sales, newest first. */
export async function listHistory(
  filters: HistoryFilters,
  limit: number,
  offset: number,
): Promise<HistoryRow[]> {
  const db = await getDb();
  const w = where(filters);
  const rows = await db.getAllAsync<Row>(
    `SELECT id, receipt_number, server_number, sold_at, customer_name, units, method_names,
            total_paise, discount_paise, status, store_id
       FROM local_sales ${w.sql}
      ORDER BY sold_at DESC, id DESC
      LIMIT ? OFFSET ?`,
    ...w.args,
    limit,
    offset,
  );
  return rows.map(toRow);
}

export interface HistoryTotals {
  count: number;
  total: number;
  discount: number;
  /** Cash taken towards the sales: what should be in the drawer from them. */
  cash: number;
  units: number;
}

export async function historyTotals(filters: HistoryFilters): Promise<HistoryTotals> {
  const db = await getDb();
  const w = where(filters);
  const row = await db.getFirstAsync<{
    count: number;
    total: number | null;
    discount: number | null;
    cash: number | null;
    units: number | null;
  }>(
    `SELECT COUNT(*) AS count, SUM(total_paise) AS total, SUM(discount_paise) AS discount,
            SUM(cash_paise) AS cash, SUM(units) AS units
       FROM local_sales ${w.sql}`,
    ...w.args,
  );
  return {
    count: row?.count ?? 0,
    total: row?.total ?? 0,
    discount: row?.discount ?? 0,
    cash: row?.cash ?? 0,
    // Quantities have at most 3 decimals; a sum of them can pick up float noise.
    units: Math.round((row?.units ?? 0) * 1000) / 1000,
  };
}

/** Every payment method name found in this tablet's sales, A-Z. */
export async function historyMethods(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ method_names: string }>(
    "SELECT DISTINCT method_names FROM local_sales WHERE method_names IS NOT NULL AND method_names <> ''",
  );
  const names = new Set<string>();
  for (const row of rows)
    row.method_names
      .split("|")
      .filter(Boolean)
      .forEach((n) => names.add(n));
  return [...names].sort((a, b) => a.localeCompare(b));
}

export interface HistorySale {
  id: string;
  receiptNumber: string;
  serverNumber: string | null;
  status: HistoryStatus;
  serverFlags: string[];
  problem: string | null;
  /** The saved copy, or null when it can't be read. */
  sale: unknown;
}

export async function getHistorySale(id: string): Promise<HistorySale | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{
    id: string;
    receipt_number: string;
    server_number: string | null;
    status: HistoryStatus;
    server_flags: string | null;
    problem: string | null;
    payload: string;
  }>(
    `SELECT id, receipt_number, server_number, status, server_flags, problem, payload
       FROM local_sales WHERE id = ?`,
    id,
  );
  if (!row) return null;
  const parse = <T>(text: string | null, fallback: T): T => {
    try {
      return text ? (JSON.parse(text) as T) : fallback;
    } catch {
      return fallback;
    }
  };
  return {
    id: row.id,
    receiptNumber: row.receipt_number,
    serverNumber: row.server_number,
    status: row.status,
    serverFlags: parse<unknown>(row.server_flags, []) as string[],
    problem: row.problem,
    sale: parse<unknown>(row.payload, null),
  };
}

/** For tests: forget the daily clean-up so it runs again. */
export async function forgetCleanupDay(): Promise<void> {
  await writeOne("DELETE FROM meta WHERE key = 'history_cleaned_on'");
}
