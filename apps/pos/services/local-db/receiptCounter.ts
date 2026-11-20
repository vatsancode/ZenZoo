import type { Db } from "./database";

/** "T1" + 7 -> "T1-000007". The prefix is this till's own (set when it is paired). */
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
