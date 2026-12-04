import type { Paise } from "@zenzoo/pricing";
import type { Category, CatalogueItem, CatalogueVariant } from "../../features/catalogue/catalogueData";
import { setCatalogueState } from "../../features/catalogue/catalogueStore";
import { getDb, writeOne, writeTransaction, type Db } from "../local-db/database";

/** What the server's catalogue pull sends (server/api/src/pos/catalogueSync.ts). */
export interface PulledItem {
  id: string;
  name: string;
  categoryId: string;
  kind: "product" | "made_to_order";
  pricing: "fixed" | "custom";
  forSale: boolean;
  enabled: boolean;
  updatedAt: string;
}
export interface PulledVariant {
  id: string;
  itemId: string;
  name: string;
  /** Missing from servers older than the barcode scan. */
  sku?: string | null;
  pricePaise: number;
  enabled: boolean;
  updatedAt: string;
}
export interface PulledCategory {
  id: string;
  name: string;
  parentId: string | null;
  updatedAt: string;
}
export interface CataloguePage {
  items: PulledItem[];
  variants: PulledVariant[];
  categories: PulledCategory[];
  next: { items: string; variants: string };
  hasMore: boolean;
}

const START_CURSOR = "1970-01-01T00:00:00.000000Z|00000000-0000-0000-0000-000000000000";

export async function getCursors(): Promise<{ items: string; variants: string }> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    "SELECT key, value FROM meta WHERE key IN ('catalogue_cursor_items', 'catalogue_cursor_variants')",
  );
  const get = (key: string) => rows.find((row) => row.key === key)?.value ?? START_CURSOR;
  return { items: get("catalogue_cursor_items"), variants: get("catalogue_cursor_variants") };
}

/**
 * Saves one pulled page in ONE local transaction, cursors included: a pull cut off halfway leaves
 * the till exactly as it was, and the same page simply comes again. Categories arrive whole, so any
 * category missing from the page was deleted and is dropped here.
 * A row the till switched on/off that the server has not heard yet keeps the till's value: the
 * pending switch is uploaded first, so the server's answer follows it on the next pull.
 */
export async function applyPage(page: CataloguePage): Promise<void> {
  await writeTransaction(async (txn) => {
    const pendingItems = new Set(
      (
        await txn.getAllAsync<{ target_id: string }>(
          "SELECT target_id FROM pending_status_changes WHERE target = 'item'",
        )
      ).map((row) => row.target_id),
    );
    const pendingVariants = new Set(
      (
        await txn.getAllAsync<{ target_id: string }>(
          "SELECT target_id FROM pending_status_changes WHERE target = 'variant'",
        )
      ).map((row) => row.target_id),
    );

    for (const item of page.items) {
      // Not-for-sale items are kept (flagged), not deleted: their variants will not be sent again
      // when the item is put back, so they must still be here.
      await txn.runAsync(
        `INSERT INTO catalogue_items (id, name, category_id, kind, pricing, enabled, for_sale, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, category_id = excluded.category_id,
           kind = excluded.kind, pricing = excluded.pricing, for_sale = excluded.for_sale,
           updated_at = excluded.updated_at,
           enabled = CASE WHEN ? THEN catalogue_items.enabled ELSE excluded.enabled END`,
        item.id,
        item.name,
        item.categoryId,
        item.kind,
        item.pricing,
        item.enabled ? 1 : 0,
        item.forSale ? 1 : 0,
        item.updatedAt,
        pendingItems.has(item.id) ? 1 : 0,
      );
    }
    for (const variant of page.variants) {
      await txn.runAsync(
        `INSERT INTO catalogue_variants (id, item_id, name, sku, price_paise, enabled, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET item_id = excluded.item_id, name = excluded.name, sku = excluded.sku,
           price_paise = excluded.price_paise, updated_at = excluded.updated_at,
           enabled = CASE WHEN ? THEN catalogue_variants.enabled ELSE excluded.enabled END`,
        variant.id,
        variant.itemId,
        variant.name,
        variant.sku?.trim() || null,
        variant.pricePaise,
        variant.enabled ? 1 : 0,
        variant.updatedAt,
        pendingVariants.has(variant.id) ? 1 : 0,
      );
    }

    await txn.runAsync("DELETE FROM categories");
    for (const category of page.categories) {
      await txn.runAsync(
        "INSERT INTO categories (id, name, parent_id, updated_at) VALUES (?, ?, ?, ?)",
        category.id,
        category.name,
        category.parentId,
        category.updatedAt,
      );
    }

    await txn.runAsync(
      "INSERT OR REPLACE INTO meta (key, value) VALUES ('catalogue_cursor_items', ?)",
      page.next.items,
    );
    await txn.runAsync(
      "INSERT OR REPLACE INTO meta (key, value) VALUES ('catalogue_cursor_variants', ?)",
      page.next.variants,
    );
  });
}

/**
 * Called when the till is paired. If the till's saved menu belongs to a different store (or to no
 * known store, from before this was recorded), the catalogue, its sync bookmarks and any unsent
 * on/off switches are cleared, so the new store's menu arrives whole. The outbox (unsent sales) is
 * never touched. Pairing to the same store again changes nothing.
 */
export async function prepareCatalogueForStore(storeId: string): Promise<void> {
  await writeTransaction(async (txn) => {
    const row = await txn.getFirstAsync<{ value: string }>(
      "SELECT value FROM meta WHERE key = 'catalogue_store_id'",
    );
    if (row?.value === storeId) return;
    await txn.runAsync("DELETE FROM catalogue_variants");
    await txn.runAsync("DELETE FROM catalogue_items");
    await txn.runAsync("DELETE FROM categories");
    await txn.runAsync("DELETE FROM pending_status_changes");
    await txn.runAsync(
      "DELETE FROM meta WHERE key IN ('catalogue_cursor_items', 'catalogue_cursor_variants', 'catalogue_synced_at')",
    );
    await txn.runAsync(
      "INSERT OR REPLACE INTO meta (key, value) VALUES ('catalogue_store_id', ?)",
      storeId,
    );
  });
  await refreshCatalogueState();
}

export async function markPulled(): Promise<void> {
  const now = new Date().toISOString();
  await writeOne("INSERT OR REPLACE INTO meta (key, value) VALUES ('catalogue_synced_at', ?)", now);
}

interface ItemRow {
  id: string;
  name: string;
  category_id: string | null;
  kind: "product" | "made_to_order";
  pricing: "fixed" | "custom";
  enabled: number;
  variant_count: number;
  min_price: number | null;
}

async function readItems(db: Db): Promise<CatalogueItem[]> {
  // A product's price is its lowest price among variants that are switched on (as in Admin).
  const rows = await db.getAllAsync<ItemRow>(
    `SELECT i.id, i.name, i.category_id, i.kind, i.pricing, i.enabled,
            (SELECT COUNT(*) FROM catalogue_variants v WHERE v.item_id = i.id) AS variant_count,
            (SELECT MIN(v.price_paise) FROM catalogue_variants v
              WHERE v.item_id = i.id AND v.enabled = 1) AS min_price
       FROM catalogue_items i
      WHERE i.for_sale = 1`,
  );
  const variantRows = await db.getAllAsync<{
    id: string;
    item_id: string;
    name: string;
    sku: string | null;
    price_paise: number;
    enabled: number;
  }>("SELECT id, item_id, name, sku, price_paise, enabled FROM catalogue_variants ORDER BY price_paise, name");
  const byItem = new Map<string, CatalogueVariant[]>();
  for (const v of variantRows) {
    const list = byItem.get(v.item_id) ?? [];
    list.push({
      id: v.id,
      name: v.name,
      price: v.price_paise as Paise,
      enabled: v.enabled === 1,
      ...(v.sku ? { sku: v.sku } : {}),
    });
    byItem.set(v.item_id, list);
  }
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    categoryId: row.category_id ?? "",
    kind: row.kind,
    pricing: row.pricing,
    ...(row.min_price === null ? {} : { price: row.min_price as Paise }),
    variantCount: row.variant_count,
    variants: byItem.get(row.id) ?? [],
    enabled: row.enabled === 1,
  }));
}

/** Reloads the in-memory catalogue (what the screens read) from the tablet's database. */
export async function refreshCatalogueState(): Promise<void> {
  const db = await getDb();
  const items = await readItems(db);
  const categories = (
    await db.getAllAsync<{ id: string; name: string; parent_id: string | null }>(
      "SELECT id, name, parent_id FROM categories",
    )
  ).map((row): Category => ({ id: row.id, name: row.name, parentId: row.parent_id }));
  const synced = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM meta WHERE key = 'catalogue_synced_at'",
  );
  setCatalogueState((current) => ({
    ...current,
    items,
    categories,
    lastSyncedAt: synced?.value ?? null,
  }));
}

// --- on/off switches -------------------------------------------------------------------------

export interface PendingChange {
  target: "item" | "variant";
  target_id: string;
  enabled: number;
  changed_at: string;
}

/**
 * Switches an item on or off on this till right away and queues the change for the server. The
 * item's variants are not touched: the item's own switch is what keeps it off the billing screen.
 */
export async function switchItemLocally(id: string, enabled: boolean): Promise<void> {
  await writeTransaction(async (txn) => {
    await txn.runAsync("UPDATE catalogue_items SET enabled = ? WHERE id = ?", enabled ? 1 : 0, id);
    await txn.runAsync(
      `INSERT INTO pending_status_changes (target, target_id, enabled, changed_at)
       VALUES ('item', ?, ?, ?)
       ON CONFLICT(target, target_id) DO UPDATE SET enabled = excluded.enabled,
         changed_at = excluded.changed_at`,
      id,
      enabled ? 1 : 0,
      new Date().toISOString(),
    );
  });
  await refreshCatalogueState();
}

export async function pendingChanges(): Promise<PendingChange[]> {
  const db = await getDb();
  return db.getAllAsync<PendingChange>(
    "SELECT * FROM pending_status_changes ORDER BY changed_at ASC",
  );
}

/**
 * The server has heard this switch (or refused it for good): it leaves the queue - but only if the
 * cashier has not switched it again while the request was on its way.
 */
export async function revertChange(change: PendingChange): Promise<void> {
  // The server refused the switch, so it still has the old value: put it back on the till.
  // Only if the cashier hasn't switched it again meanwhile (then that newer switch is still queued).
  const table = change.target === "item" ? "catalogue_items" : "catalogue_variants";
  await writeTransaction(async (txn) => {
    const removed = await txn.runAsync(
      "DELETE FROM pending_status_changes WHERE target = ? AND target_id = ? AND changed_at = ?",
      change.target,
      change.target_id,
      change.changed_at,
    );
    if (removed.changes > 0) {
      await txn.runAsync(
        `UPDATE ${table} SET enabled = ? WHERE id = ?`,
        change.enabled ? 0 : 1,
        change.target_id,
      );
    }
  });
  await refreshCatalogueState();
}

export async function clearChange(change: PendingChange): Promise<void> {
  await writeOne(
    "DELETE FROM pending_status_changes WHERE target = ? AND target_id = ? AND changed_at = ?",
    change.target,
    change.target_id,
    change.changed_at,
  );
}
