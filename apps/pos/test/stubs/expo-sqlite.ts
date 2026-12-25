import { DatabaseSync } from "node:sqlite";

/** The parts of expo-sqlite the till uses, over Node's own SQLite, with a real file on disk. */
export type SQLiteBindValue = string | number | null;
export interface SQLiteRunResult {
  changes: number;
}

/** While true, every transaction fails, as on a tablet with no space left. */
export const disk = { full: false };

let file = "";
export function useDatabaseFile(path: string): void {
  file = path;
}

export class SQLiteDatabase {
  private readonly db = new DatabaseSync(file);
  constructor() {
    this.db.exec("PRAGMA busy_timeout = 2000");
  }
  async execAsync(sql: string) {
    this.db.exec(sql);
  }
  async runAsync(sql: string, ...params: SQLiteBindValue[]): Promise<SQLiteRunResult> {
    return { changes: Number(this.db.prepare(sql).run(...params).changes) };
  }
  async getFirstAsync<T>(sql: string, ...params: SQLiteBindValue[]): Promise<T | null> {
    return (this.db.prepare(sql).get(...params) as T | undefined) ?? null;
  }
  async getAllAsync<T>(sql: string, ...params: SQLiteBindValue[]): Promise<T[]> {
    return this.db.prepare(sql).all(...params) as T[];
  }
  /** On its own connection, as on the tablet. */
  async withExclusiveTransactionAsync(task: (txn: SQLiteDatabase) => Promise<void>) {
    if (disk.full) throw new Error("database or disk is full");
    const txn = new SQLiteDatabase();
    try {
      await txn.execAsync("BEGIN");
      await task(txn);
      await txn.execAsync("COMMIT");
    } catch (error) {
      await txn.execAsync("ROLLBACK");
      throw error;
    } finally {
      txn.db.close();
    }
  }
}

export async function openDatabaseAsync(): Promise<SQLiteDatabase> {
  return new SQLiteDatabase();
}
