import type { Paise } from "@zenzoo/pricing";
import { getDb, writeOne, writeTransaction } from "../local-db/database";

/** What the server's customer pull sends (server/api/src/capabilities/reads/pullTillCustomers.ts). */
export interface PulledCustomer {
  id: string;
  name: string;
  phone: string | null;
  /** Above 0 they owe the shop, below 0 they hold store credit. */
  balancePaise: number;
  /** False once archived. */
  active: boolean;
  updatedAt: string;
}
export interface CustomerPage {
  customers: PulledCustomer[];
  next: string;
  hasMore: boolean;
}

/** A customer as this till last heard of them. */
export interface LocalCustomer {
  id: string;
  name: string;
  phone: string | null;
  /** What they owe the shop on account. */
  owes: Paise;
  /** What the shop owes them as store credit. */
  credit: Paise;
}

const START_CURSOR = "1970-01-01T00:00:00.000000Z|00000000-0000-0000-0000-000000000000";

// --- telling screens the saved customers changed ----------------------------------------------

type Listener = () => void;
const listeners = new Set<Listener>();
let version = 0;
// Goes up every time the customers are cleared, so a page asked for before that is thrown away.
let generation = 0;

export function subscribeCustomers(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Changes whenever the saved customers may have changed. */
export function customersVersion(): number {
  return version;
}

export function customersGeneration(): number {
  return generation;
}

function changed(): void {
  version += 1;
  listeners.forEach((listener) => listener());
}

// --- saving what the server sends -------------------------------------------------------------

export async function getCustomerCursor(): Promise<string> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM meta WHERE key = 'customer_cursor'",
  );
  return row?.value ?? START_CURSOR;
}

/**
 * Saves one pulled page and its bookmark in ONE transaction, so a pull cut off halfway carries on
 * from the last whole page. Archived customers are removed: nothing on the till points at them, and
 * a restored one arrives again in full. Returns false, saving nothing, if the customers were
 * cleared after this page was asked for.
 */
export async function applyCustomerPage(page: CustomerPage, askedIn: number): Promise<boolean> {
  let saved = false;
  await writeTransaction(async (txn) => {
    if (askedIn !== generation) return;
    for (const customer of page.customers) {
      if (!customer.active) {
        await txn.runAsync("DELETE FROM customers WHERE id = ?", customer.id);
        continue;
      }
      await txn.runAsync(
        `INSERT INTO customers (id, name, phone, owes_paise, credit_paise, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, phone = excluded.phone,
           owes_paise = excluded.owes_paise, credit_paise = excluded.credit_paise,
           updated_at = excluded.updated_at`,
        customer.id,
        customer.name,
        customer.phone,
        Math.max(customer.balancePaise, 0),
        Math.max(-customer.balancePaise, 0),
        customer.updatedAt,
      );
    }
    await txn.runAsync(
      "INSERT OR REPLACE INTO meta (key, value) VALUES ('customer_cursor', ?)",
      page.next,
    );
    saved = true;
  });
  if (saved && page.customers.length > 0) changed();
  return saved;
}

/** Records that every page has arrived at least once. */
export async function markCustomersPulled(): Promise<void> {
  const before = await customersPulled();
  await writeOne(
    "INSERT OR REPLACE INTO meta (key, value) VALUES ('customer_synced_at', ?)",
    new Date().toISOString(),
  );
  if (!before) changed();
}

/** False until the whole list has reached this till once. */
export async function customersPulled(): Promise<boolean> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM meta WHERE key = 'customer_synced_at'",
  );
  return row !== null;
}

// --- reading ------------------------------------------------------------------------------------

interface Row {
  id: string;
  name: string;
  phone: string | null;
  owes_paise: number;
  credit_paise: number;
}

const COLUMNS = "id, name, phone, owes_paise, credit_paise";

const toCustomer = (row: Row): LocalCustomer => ({
  id: row.id,
  name: row.name,
  phone: row.phone,
  owes: row.owes_paise as Paise,
  credit: row.credit_paise as Paise,
});

const likeText = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;

/**
 * Customers matching a name or phone, by name. Phones are saved without spaces or dashes, so those
 * are dropped from what was typed. Blank search returns the first `limit` customers.
 */
export async function searchCustomers(query: string, limit: number): Promise<LocalCustomer[]> {
  const db = await getDb();
  const needle = query.trim();
  if (!needle) {
    const rows = await db.getAllAsync<Row>(
      `SELECT ${COLUMNS} FROM customers ORDER BY name COLLATE NOCASE LIMIT ?`,
      limit,
    );
    return rows.map(toCustomer);
  }
  // Only something that looks like a number is matched against phones: "Shop 2" is a name.
  const digits = /^[\d\s()+-]+$/.test(needle) ? needle.replace(/\D/g, "") : "";
  const rows = await db.getAllAsync<Row>(
    `SELECT ${COLUMNS} FROM customers
      WHERE name LIKE ? ESCAPE '\\' OR (? <> '' AND phone LIKE ?)
      ORDER BY name COLLATE NOCASE LIMIT ?`,
    likeText(needle),
    digits,
    `%${digits}%`,
    limit,
  );
  return rows.map(toCustomer);
}

export async function getLocalCustomer(id: string): Promise<LocalCustomer | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<Row>(`SELECT ${COLUMNS} FROM customers WHERE id = ?`, id);
  return row ? toCustomer(row) : null;
}

// --- clearing -----------------------------------------------------------------------------------

/** Removes every saved customer and the bookmark. Unsent sales are never touched. */
export async function clearCustomers(): Promise<void> {
  generation += 1;
  await writeTransaction(async (txn) => {
    await txn.runAsync("DELETE FROM customers");
    await txn.runAsync(
      "DELETE FROM meta WHERE key IN ('customer_cursor', 'customer_synced_at', 'customer_store_id')",
    );
  });
  changed();
}

/**
 * Called when the till is paired. A till moved to another store (which may belong to another
 * business) must not keep the old one's customers; pairing to the same store changes nothing.
 */
export async function prepareCustomersForStore(storeId: string): Promise<void> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM meta WHERE key = 'customer_store_id'",
  );
  if (row?.value === storeId) return;
  await clearCustomers();
  await writeOne(
    "INSERT OR REPLACE INTO meta (key, value) VALUES ('customer_store_id', ?)",
    storeId,
  );
}
