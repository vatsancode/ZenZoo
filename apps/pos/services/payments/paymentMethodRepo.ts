import { getDb, writeOne, writeTransaction } from "../local-db/database";

/** What the server's pull sends (server/api/src/capabilities/reads/pullTillPaymentMethods.ts). */
export interface PulledPaymentMethods {
  methods: { id: string; code: string; name: string; updatedAt: string }[];
}

/** A way of taking money, as this till last heard of it. */
export interface LocalPaymentMethod {
  id: string;
  code: string;
  name: string;
}

// --- telling screens the saved list changed ---------------------------------------------------

type Listener = () => void;
const listeners = new Set<Listener>();
let version = 0;
// Goes up every time the list is cleared, so an answer asked for before that is thrown away.
let generation = 0;

export function subscribePaymentMethods(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Changes whenever the saved list may have changed. */
export function paymentMethodsVersion(): number {
  return version;
}

export function paymentMethodsGeneration(): number {
  return generation;
}

function changed(): void {
  version += 1;
  listeners.forEach((listener) => listener());
}

// --- saving and reading -------------------------------------------------------------------------

/**
 * Replaces the whole saved list with the server's, in ONE transaction, so a method that is gone
 * there is gone here and the till never holds half a list. Saves nothing if the list was cleared
 * after this answer was asked for.
 */
export async function replacePaymentMethods(
  pulled: PulledPaymentMethods,
  askedIn: number,
): Promise<boolean> {
  const before = await readPaymentMethods();
  let saved = false;
  await writeTransaction(async (txn) => {
    if (askedIn !== generation) return;
    await txn.runAsync("DELETE FROM payment_methods");
    for (const [index, method] of pulled.methods.entries()) {
      await txn.runAsync(
        `INSERT INTO payment_methods (id, code, name, sort_order, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
        method.id,
        method.code,
        method.name,
        index,
        method.updatedAt,
      );
    }
    await txn.runAsync(
      "INSERT OR REPLACE INTO meta (key, value) VALUES ('payment_methods_synced_at', ?)",
      new Date().toISOString(),
    );
    saved = true;
  });
  // Screens are only told when something they show is different (or this is the first list).
  const same = (list: LocalPaymentMethod[]) =>
    JSON.stringify(list.map(({ id, code, name }) => [id, code, name]));
  if (saved && (!before.pulled || same(before.methods) !== same(pulled.methods))) changed();
  return saved;
}

/** The saved list in the server's order. `pulled` is false until a list has arrived once. */
export async function readPaymentMethods(): Promise<{
  methods: LocalPaymentMethod[];
  pulled: boolean;
}> {
  const db = await getDb();
  const synced = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM meta WHERE key = 'payment_methods_synced_at'",
  );
  const methods = await db.getAllAsync<LocalPaymentMethod>(
    "SELECT id, code, name FROM payment_methods ORDER BY sort_order",
  );
  return { methods, pulled: synced !== null };
}

// --- clearing -----------------------------------------------------------------------------------

export async function clearPaymentMethods(): Promise<void> {
  generation += 1;
  await writeTransaction(async (txn) => {
    await txn.runAsync("DELETE FROM payment_methods");
    await txn.runAsync(
      "DELETE FROM meta WHERE key IN ('payment_methods_synced_at', 'payment_methods_store_id')",
    );
  });
  changed();
}

/**
 * Called when the till is paired. A till moved to another store must not offer the old store's
 * methods; pairing to the same store changes nothing.
 */
export async function preparePaymentMethodsForStore(storeId: string): Promise<void> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM meta WHERE key = 'payment_methods_store_id'",
  );
  if (row?.value === storeId) return;
  await clearPaymentMethods();
  await writeOne(
    "INSERT OR REPLACE INTO meta (key, value) VALUES ('payment_methods_store_id', ?)",
    storeId,
  );
}
