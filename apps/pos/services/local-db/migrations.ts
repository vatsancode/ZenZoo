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
];

export const LATEST_SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1]!.version;
