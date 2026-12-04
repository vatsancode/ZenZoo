import { getDb, writeOne } from "./database";

/**
 * Small settings that belong to this tablet (the printer it uses), kept in the `meta` table as
 * JSON so they survive closing the app and app updates. Unknown keys are ignored by readers.
 */
export async function readDeviceSetting<T>(key: string): Promise<T | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>("SELECT value FROM meta WHERE key = ?", `setting:${key}`);
  if (!row) return null;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return null;
  }
}

export async function saveDeviceSetting(key: string, value: unknown): Promise<void> {
  await writeOne("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)", `setting:${key}`, JSON.stringify(value));
}
