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
