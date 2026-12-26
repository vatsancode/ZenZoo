/**
 * The till's database structure, as an ordered list of steps. A step runs once per tablet, in
 * order, and the number of the last step that ran is kept in `meta` (key "schema_version"). On
 * every launch the runner applies only the steps a tablet is missing, so an older tablet catches
 * up by itself after an update.
 *
 * Rules: never edit a step that has shipped - add a new one. Steps only add or reshape; they must
 * never drop `outbox`, because it can hold sales that have not reached the server yet.
 * Money is whole paise (integers). Ids are the server's own uuids, so a pulled row replaces its
 * local copy. Times are ISO-8601 strings in UTC.
 */
export interface Migration {
  version: number;
  name: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: "offline_foundation",
    sql: `
      CREATE TABLE categories (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        parent_id TEXT,
        updated_at TEXT NOT NULL
      );

      -- What the till can sell. A product item gets its prices from its variants.
      CREATE TABLE catalogue_items (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        category_id TEXT,
        kind TEXT NOT NULL CHECK (kind IN ('product', 'made_to_order')),
        pricing TEXT NOT NULL CHECK (pricing IN ('fixed', 'custom')),
        price_paise INTEGER,
        enabled INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX idx_catalogue_items_category ON catalogue_items (category_id);
      CREATE INDEX idx_catalogue_items_name ON catalogue_items (name COLLATE NOCASE);

      CREATE TABLE catalogue_variants (
        id TEXT PRIMARY KEY NOT NULL,
        item_id TEXT NOT NULL,
        name TEXT NOT NULL,
        price_paise INTEGER NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX idx_catalogue_variants_item ON catalogue_variants (item_id);

      -- owes = what they owe the shop; credit = what the shop owes them. Both are the last
      -- balance the till heard; the server re-checks when a sale uploads.
      CREATE TABLE customers (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        phone TEXT,
        owes_paise INTEGER NOT NULL DEFAULT 0,
        credit_paise INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX idx_customers_name ON customers (name COLLATE NOCASE);
      CREATE INDEX idx_customers_phone ON customers (phone);

      CREATE TABLE payment_methods (
        id TEXT PRIMARY KEY NOT NULL,
        code TEXT NOT NULL,
        name TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE payment_accounts (
        id TEXT PRIMARY KEY NOT NULL,
        code TEXT NOT NULL,
        name TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      -- Sales saved on this till that the server has not confirmed yet. id is the sale's own uuid
      -- (made on the till), so sending it twice can never save it twice. payload is the whole sale
      -- exactly as it will be uploaded. A row is deleted only after the server says it has it.
      --   pending      waiting to upload (or to retry, once next_attempt_at has passed)
      --   sending      in the batch currently on its way
      --   needs_review the server refused it; a manager must look (last_error says why)
      CREATE TABLE outbox (
        id TEXT PRIMARY KEY NOT NULL,
        receipt_number TEXT NOT NULL,
        payload TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'needs_review')),
        attempts INTEGER NOT NULL DEFAULT 0,
        last_error TEXT,
        occurred_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        next_attempt_at TEXT
      );
      CREATE INDEX idx_outbox_queue ON outbox (status, occurred_at);

      -- The last receipt number this till used, one row per prefix. Numbers are handed out here,
      -- not by the server, so a receipt can be printed with no connection.
      CREATE TABLE receipt_counter (
        prefix TEXT PRIMARY KEY NOT NULL,
        last_number INTEGER NOT NULL DEFAULT 0
      );
    `,
  },
  {
    version: 2,
    name: "catalogue_status_changes",
    sql: `
      -- On/off switches made on this till that the server has not heard yet. One row per item or
      -- variant (a newer switch replaces an older one), oldest first when uploaded. A row is deleted
      -- only after the server confirms it; a refused one stays, marked, until the next pull
      -- puts the server's answer back on the till.
      CREATE TABLE pending_status_changes (
        target TEXT NOT NULL CHECK (target IN ('item', 'variant')),
        target_id TEXT NOT NULL,
        enabled INTEGER NOT NULL,
        changed_at TEXT NOT NULL,
        PRIMARY KEY (target, target_id)
      );
    `,
  },
  {
    version: 3,
    name: "catalogue_items_for_sale",
    sql: `
      -- An item the store took off its catalogue stays on the till (with its variants) but is hidden
      -- from the menu, so putting it back needs nothing re-sent: the pull never re-sends variants
      -- that have not changed.
      ALTER TABLE catalogue_items ADD COLUMN for_sale INTEGER NOT NULL DEFAULT 1;
    `,
  },
  {
    version: 4,
    name: "local_sales",
    sql: `
      -- Every sale made on this till, kept after it uploads: the till's own history, for reprints
      -- and for showing what is still waiting. outbox is only the upload queue. payload is the
      -- whole sale. Nothing here is removed when the till is paired again or switched off.
      CREATE TABLE local_sales (
        id TEXT PRIMARY KEY NOT NULL,
        receipt_number TEXT NOT NULL UNIQUE,
        sold_at TEXT NOT NULL,
        total_paise INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'waiting'
          CHECK (status IN ('waiting', 'uploaded', 'needs_review')),
        payload TEXT NOT NULL
      );
      CREATE INDEX idx_local_sales_sold_at ON local_sales (sold_at);
    `,
  },
  {
    version: 5,
    name: "sale_upload",
    sql: `
      -- The store a queued sale was made for, so a till moved to another store never sends it as
      -- that store's. Sales queued before this step get it from their payload when the uploader
      -- first runs.
      ALTER TABLE outbox ADD COLUMN store_id TEXT;
      CREATE INDEX idx_outbox_store ON outbox (store_id, status);

      -- What the server said: the number it saved the sale under and its flags, or why the sale
      -- needs attention (problem_kind: rejected, held, too_large or unreadable).
      ALTER TABLE local_sales ADD COLUMN server_number TEXT;
      ALTER TABLE local_sales ADD COLUMN server_flags TEXT;
      ALTER TABLE local_sales ADD COLUMN problem TEXT;
      ALTER TABLE local_sales ADD COLUMN problem_kind TEXT;
    `,
  },
  {
    version: 6,
    name: "sales_history",
    sql: `
      -- What the Sales screen searches, filters and adds up, taken from each sale's saved copy
      -- (services/local-db/salesHistory.ts). Sales saved before this step get them when the app
      -- next starts. units is empty when a saved copy can't be read.
      ALTER TABLE local_sales ADD COLUMN customer_name TEXT;
      ALTER TABLE local_sales ADD COLUMN search_text TEXT;
      ALTER TABLE local_sales ADD COLUMN method_names TEXT;
      ALTER TABLE local_sales ADD COLUMN cash_paise INTEGER;
      ALTER TABLE local_sales ADD COLUMN discount_paise INTEGER;
      ALTER TABLE local_sales ADD COLUMN units REAL;
      ALTER TABLE local_sales ADD COLUMN store_id TEXT;
      CREATE INDEX idx_local_sales_status ON local_sales (status, sold_at);
    `,
  },
  {
    version: 7,
    name: "variant_sku",
    sql: `
      -- A variant's SKU (the product's barcode), so a barcode scan finds it with no connection.
      -- The variants cursor is cleared so the next pull sends every variant again, with its SKU.
      ALTER TABLE catalogue_variants ADD COLUMN sku TEXT;
      CREATE INDEX idx_catalogue_variants_sku ON catalogue_variants (sku);
      DELETE FROM meta WHERE key = 'catalogue_cursor_variants';
    `,
  },
  {
    version: 8,
    name: "open_bills",
    sql: `
      -- Bills not paid yet, so they are still there after the app is closed. payload is the whole
      -- bill. paid is set together with saving its sale; a row leaves when its bill is paid or voided.
      CREATE TABLE open_bills (
        id TEXT PRIMARY KEY NOT NULL,
        store_id TEXT NOT NULL,
        payload TEXT NOT NULL,
        paid INTEGER NOT NULL DEFAULT 0
      );
    `,
  },
  {
    version: 9,
    name: "kitchen_orders",
    sql: `
      -- What was sent to the kitchen from this till's bills. closed is served or cancelled; a row
      -- leaves when its order is closed and its bill paid, or its bill is voided. payload is the
      -- order's status, time and items.
      CREATE TABLE kitchen_orders (
        id TEXT PRIMARY KEY NOT NULL,
        store_id TEXT NOT NULL,
        bill_id TEXT NOT NULL,
        bill_name TEXT NOT NULL,
        order_number INTEGER NOT NULL,
        paid INTEGER NOT NULL DEFAULT 0,
        closed INTEGER NOT NULL DEFAULT 0,
        payload TEXT NOT NULL
      );
      CREATE INDEX idx_kitchen_orders_bill ON kitchen_orders (bill_id);

      -- Changes the server has not heard yet, sent one at a time in this order.
      CREATE TABLE kitchen_queue (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        store_id TEXT NOT NULL,
        order_id TEXT,
        bill_id TEXT NOT NULL,
        action TEXT NOT NULL,
        payload TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX idx_kitchen_queue_order ON kitchen_queue (order_id);
    `,
  },
  {
    version: 10,
    name: "table_bills",
    sql: `
      -- On a table tablet: bills sent to the counter and not finished there yet. payload is the whole
      -- bill, to open it again when it comes back. A bill is here or in open_bills, never in both.
      -- status is what the server last said; until the queue has sent the bill it says nothing.
      CREATE TABLE sent_bills (
        id TEXT PRIMARY KEY NOT NULL,
        store_id TEXT NOT NULL,
        version INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'waiting',
        counter_name TEXT,
        payload TEXT NOT NULL
      );

      -- On a till: set for a bill that came from a table, and must be reported when it is finished.
      ALTER TABLE open_bills ADD COLUMN table_version INTEGER;
    `,
  },
];

export const LATEST_SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1]!.version;
