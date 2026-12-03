import * as SQLite from "expo-sqlite";
import { LATEST_SCHEMA_VERSION, MIGRATIONS } from "./migrations";

export type Db = SQLite.SQLiteDatabase;

const DB_NAME = "zenzoo-pos.db";

let opening: Promise<Db> | null = null;

/** Reads the tablet's current structure version (0 for a brand-new database). */
async function currentVersion(db: Db): Promise<number> {
  await db.execAsync(
    "CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);",
  );
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM meta WHERE key = 'schema_version'",
  );
  return row ? Number(row.value) : 0;
}

/**
 * Brings the database up to the newest structure. Each missing step runs in its own transaction
 * together with the version bump, so a step either fully applies or not at all - a crash halfway
 * leaves the tablet on the old version, and the step simply runs again next launch.
 */
export async function runMigrations(db: Db): Promise<void> {
  const version = await currentVersion(db);
  if (version > LATEST_SCHEMA_VERSION) {
    // A newer app wrote this database, then an older build was installed over it.
    throw new Error(
      `This till's data is from a newer app version (${version}). Update the app to continue.`,
    );
  }
  for (const step of MIGRATIONS) {
    if (step.version <= version) continue;
    await db.withExclusiveTransactionAsync(async (txn) => {
      await txn.execAsync(step.sql);
      await txn.runAsync(
        "INSERT OR REPLACE INTO meta (key, value) VALUES ('schema_version', ?)",
        String(step.version),
      );
    });
  }
}

/**
 * The one database connection for the whole app. Opened and migrated the first time anything asks
 * for it; every later call gets the same connection. Call it (once) at app start so a broken
 * database shows up before the first sale, not during it.
 */
export function getDb(): Promise<Db> {
  if (!opening) {
    opening = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      // WAL keeps writes fast and lets a read run while a write is going on.
      await db.execAsync("PRAGMA journal_mode = WAL;");
      await runMigrations(db);
      return db;
    })().catch((error) => {
      opening = null; // let the next call try again
      throw error;
    });
  }
  return opening;
}

// --- writing ----------------------------------------------------------------------------------

/** The transaction handed to `writeTransaction`'s task. */
export type WriteTxn = Parameters<Parameters<Db["withExclusiveTransactionAsync"]>[0]>[0];

let lastWrite: Promise<unknown> = Promise.resolve();

// SQLite takes one writer at a time, and each transaction here opens its own connection, so a
// second write that starts while one is running fails with "database is locked" instead of
// waiting. Every write therefore queues behind the one before it. A failed write does not stop the
// queue. Never start a write from inside a write's task: it would wait for itself.
function inTurn<T>(task: () => Promise<T>): Promise<T> {
  const result = lastWrite.then(task);
  lastWrite = result.catch(() => undefined);
  return result;
}

/** Several changes that are saved together or not at all. */
export function writeTransaction(task: (txn: WriteTxn) => Promise<void>): Promise<void> {
  return inTurn(async () => (await getDb()).withExclusiveTransactionAsync(task));
}

/** One change on its own. */
export function writeOne(
  sql: string,
  ...params: SQLite.SQLiteBindValue[]
): Promise<SQLite.SQLiteRunResult> {
  return inTurn(async () => (await getDb()).runAsync(sql, ...params));
}
