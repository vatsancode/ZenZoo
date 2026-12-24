// M9: the dashboard of a busy shop. 100 bills a day used to stop it opening (too many rows, or
// over the time limit), so this fills a shop with 60 such days and checks that it opens every
// time, for one person and for several at once, and that its figures match the raw rows.
import { writeFileSync } from "node:fs";
import { seed, signedIn, Results } from "../lib/context.mjs";
import { bulkWrite, one, q, rows } from "../lib/db.mjs";

const r = new Results("m9");
const owner = await signedIn("owner");
const main = seed.stores.main;
const DAYS = 60;
const PER_DAY = 100;
const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const back = (n) => new Date(Date.parse(`${today}T00:00:00Z`) - n * 864e5).toISOString().slice(0, 10);
const skus = ["RICE1", "MILK", "NB100"].map((sku) => seed.variants[sku]);

// 3 lines a bill, no tax or discount, each from its own batch at a cost of 7.35.
bulkWrite(`
  CREATE TEMP TABLE v ON COMMIT DROP AS
    SELECT id variant_id, uuidv7() batch_id FROM variants WHERE id IN (${skus.map(q).join(",")});
  INSERT INTO inventory_batches (id, tenant_id, store_id, variant_id, barcode, received_quantity, available_quantity, unit_cost)
    SELECT batch_id, ${q(seed.tenantId)}, ${q(main)}, variant_id, 'M9-' || variant_id, 100000, 100, 7.35 FROM v;
  CREATE TEMP TABLE b ON COMMIT DROP AS
    SELECT uuidv7() id, row_number() OVER () n,
           (d::date + time '10:00' + i * interval '5 minutes') AT TIME ZONE 'Asia/Kolkata' sold
      FROM generate_series(${q(back(DAYS))}::date, ${q(back(1))}::date, interval '1 day') d, generate_series(1, ${PER_DAY}) i;
  CREATE TEMP TABLE l ON COMMIT DROP AS
    SELECT uuidv7() id, b.id sale_id, v.*, 1 + b.n % 3 qty, 40 + b.n % 7 price FROM b, v;
  INSERT INTO sales (id, tenant_id, store_id, created_by, status, sale_number, sold_at, subtotal_amount, total_amount)
    SELECT b.id, ${q(seed.tenantId)}, ${q(main)}, ${q(seed.users.owner.id)}, 'completed', 'M9-' || b.n, b.sold,
           sum(qty * price), sum(qty * price) FROM b JOIN l ON l.sale_id = b.id GROUP BY b.id, b.n, b.sold;
  INSERT INTO sale_items (id, tenant_id, store_id, sale_id, variant_id, quantity, unit_price, line_total)
    SELECT id, ${q(seed.tenantId)}, ${q(main)}, sale_id, variant_id, qty, price, qty * price FROM l;
  INSERT INTO sale_item_batches (tenant_id, store_id, variant_id, sale_item_id, batch_id, quantity)
    SELECT ${q(seed.tenantId)}, ${q(main)}, variant_id, id, batch_id, qty FROM l`);

const open = async (from, to) => {
  const started = performance.now();
  const res = await owner.raw("GET", `/dashboard?storeId=${main}&from=${from}&to=${to}&timeZone=Asia/Kolkata`);
  return { status: res.status, body: res.body, ms: Math.round(performance.now() - started) };
};
const slowest = (list) => Math.max(...list.map((x) => x.ms));
const failed = (list) => list.filter((x) => x.status !== 200).length;

for (const [id, days] of [["M9-1", 7], ["M9-2", 30]]) {
  const from = back(days);
  const to = back(1);
  // A dozen in a row: the database changes how it plans a query after the first few runs.
  const list = [];
  for (let i = 0; i < 12; i += 1) list.push(await open(from, to));
  r.eq(`${id}a`, `${days} days opens 12 times in a row, slowest ${slowest(list)} ms; failures`, 0, failed(list));
  const together = await Promise.all(Array.from({ length: 10 }, () => open(from, to)));
  r.eq(`${id}b`, `${days} days opens for 10 people at once, slowest ${slowest(together)} ms; failures`, 0, failed(together));

  const d = list[0].body;
  const during = `s.store_id = ${q(main)} AND s.status = 'completed' AND (s.sold_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${q(from)} AND ${q(to)}`;
  const raw = one(`SELECT count(*)::int orders, sum(s.total_amount - coalesce((SELECT sum(refund_amount) FROM sale_returns x
    WHERE x.sale_id = s.id AND x.status = 'completed'), 0))::float revenue FROM sales s WHERE ${during}`);
  r.eq(`${id}c`, `${days} days: orders`, raw.orders, d.totals.orders);
  r.eq(`${id}d`, `${days} days: revenue`, raw.revenue, d.totals.revenue);
  const sum = (list, key) => Math.round(list.reduce((a, x) => a + x[key], 0) * 100) / 100;
  r.eq(`${id}e`, `${days} days: categories add up to revenue`, raw.revenue, sum(d.categories, "revenue"));
  r.eq(`${id}f`, `${days} days: the daily graph adds up to revenue`, raw.revenue, sum(d.series, "revenue"));
  const perDay = rows(`SELECT count(*)::int n FROM sales s WHERE ${during} GROUP BY (s.sold_at AT TIME ZONE 'Asia/Kolkata')::date ORDER BY (s.sold_at AT TIME ZONE 'Asia/Kolkata')::date`);
  r.eq(`${id}g`, `${days} days: bills on each day`, perDay.map((x) => x.n), d.series.map((x) => x.orders));
}

writeFileSync(new URL("../results/m9.json", import.meta.url), JSON.stringify(r.items, null, 2));
console.log(`\nM9 done: ${r.items.length} checks, ${r.items.filter((i) => i.verdict === "BUG").length} bugs`);
