import { getDb, writeOne, type Db } from "./database";

/**
 * What this pairing's receipt numbers start with ("T3"). The server hands it out and sends it with
 * the PIN sign-in; it is kept here so the till can number receipts itself.
 */
export async function getReceiptPrefix(): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM meta WHERE key = 'receipt_prefix'",
  );
  return row?.value ?? null;
}

export async function saveReceiptPrefix(prefix: string): Promise<void> {
  await writeOne("INSERT OR REPLACE INTO meta (key, value) VALUES ('receipt_prefix', ?)", prefix);
}

/** Called when the till is paired: the old pairing's prefix must not number another sale. */
export async function forgetReceiptPrefix(): Promise<void> {
  await writeOne("DELETE FROM meta WHERE key = 'receipt_prefix'");
}

/** "T1" + 7 -> "T1-000007". */
export function formatReceiptNumber(prefix: string, n: number): string {
  return `${prefix}-${String(n).padStart(6, "0")}`;
}

/** Takes the next number inside the caller's open transaction, so it can't be skipped or reused. */
export async function takeReceiptNumber(
  txn: Pick<Db, "runAsync" | "getFirstAsync">,
  prefix: string,
): Promise<string> {
  await txn.runAsync(
    "INSERT OR IGNORE INTO receipt_counter (prefix, last_number) VALUES (?, 0)",
    prefix,
  );
  await txn.runAsync(
    "UPDATE receipt_counter SET last_number = last_number + 1 WHERE prefix = ?",
    prefix,
  );
  const row = await txn.getFirstAsync<{ last_number: number }>(
    "SELECT last_number FROM receipt_counter WHERE prefix = ?",
    prefix,
  );
  if (!row) throw new Error("Receipt counter missing.");
  return formatReceiptNumber(prefix, row.last_number);
}
