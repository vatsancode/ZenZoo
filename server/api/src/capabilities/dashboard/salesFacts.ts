import { returnTaxes, toPaise } from "@zenzoo/pricing";
import { Prisma } from "@prisma/client";
import { addQuantities, toQuantity } from "../../shared/quantity";
import type { TenantTx } from "../../shared/tenantContext";
import { lineCost, returnedByBatch } from "../sales/lineCost";
import { shopDayOf, shopDayStart } from "../sales/salesFilter";
import {
  addDays,
  linesIn,
  round,
  type DashboardLine,
  type DashboardSale,
  type DateRange,
} from "./metrics";

/**
 * Fetches what the dashboard needs to know about sales. A busy shop has thousands of bills in a
 * range, far too many to load one by one, so the database adds them up and sends back one row per
 * day and one per variant. Only bills with a completed return are loaded whole: splitting a refund
 * over a bill's lines has its own rules (returnTaxes, lineCost), and those stay in one place.
 */

export interface SalesFacts {
  /** Bills with a return one by one, and every other bill rolled up to one entry per day. */
  sales: DashboardSale[];
  /** What was sold in the range itself, for categories and top products. */
  lines: DashboardLine[];
}

const HALF_HOUR = 30 * 60_000;
/** Where a day can start, in half hours either side of the expected moment, nearest first. */
const SHIFTS = [0, 1, -1, 2, -2, 3, -3, 4, -4];

/**
 * The moment each shop day from `from` to `to` starts, plus the moment `to` ends. Normally 24 hours
 * apart; checked against the calendar, as some places change their clocks at midnight itself.
 */
export function shopDayStarts(from: string, to: string, timeZone: string): Date[] {
  const dayOf = shopDayOf(timeZone);
  const starts: Date[] = [];
  const end = addDays(to, 1);
  let expected = shopDayStart(from, timeZone).getTime();
  for (let day = from; day <= end; day = addDays(day, 1)) {
    const start = SHIFTS.map((shift) => expected + shift * HALF_HOUR).find(
      (at) => dayOf(new Date(at)) === day && dayOf(new Date(at - 1)) < day,
    );
    const at = start === undefined ? shopDayStart(day, timeZone) : new Date(start);
    starts.push(at);
    expected = at.getTime() + 24 * 60 * 60_000;
  }
  return starts;
}

const productName = (product: string, variant: string) =>
  variant === product ? product : `${product} - ${variant}`;

const num = (value: Prisma.Decimal | null) => value?.toNumber() ?? 0;

/** One bill with returns, as the database hands it over. Amounts are text, to stay exact. */
interface ReturnedBill {
  day: number;
  total: Prisma.Decimal;
  tax: Prisma.Decimal;
  items: {
    id: string;
    quantity: string;
    tax: string;
    total: string;
    variant: string;
    product: string;
    category: string;
    batches: { id: string; quantity: string; cost: string }[] | null;
  }[];
  returns: {
    value: string;
    refund: string;
    items: { sale_item_id: string; sale_item_batch_id: string; quantity: string }[] | null;
  }[];
}

function returnedSale(bill: ReturnedBill, day: string): DashboardSale {
  const returns = bill.returns.map((ret) => ({ ...ret, items: ret.items ?? [] }));
  const backByBatch = returnedByBatch(returns.map((ret) => ({ sale_return_items: ret.items })));
  const back = new Map<string, { units: number; refund: number; tax: number }>();
  const backFor = (id: string) => {
    const entry = back.get(id) ?? { units: 0, refund: 0, tax: 0 };
    back.set(id, entry);
    return entry;
  };
  for (const item of returns.flatMap((ret) => ret.items)) {
    const entry = backFor(item.sale_item_id);
    entry.units = addQuantities(entry.units, toQuantity(item.quantity));
  }
  // Each return's money and GST, split over the lines it brought back.
  const split = returnTaxes(
    bill.items.map((item) => ({
      id: item.id,
      quantity: toQuantity(item.quantity),
      total: toPaise(item.total),
      tax: toPaise(item.tax),
    })),
    returns.map((ret) => ({
      items: ret.items.map((item) => ({
        saleItemId: item.sale_item_id,
        quantity: toQuantity(item.quantity),
      })),
      value: toPaise(ret.value),
      refund: toPaise(ret.refund),
    })),
  );
  for (const part of split.flatMap((ret) => ret.lines)) {
    const entry = backFor(part.saleItemId);
    entry.refund += part.refund;
    entry.tax += part.refundTax;
  }
  const taxBack = split.reduce((sum, ret) => sum + ret.refundedTax, 0);
  return {
    day,
    total: num(bill.total),
    refunded: returns.reduce((sum, ret) => sum + toPaise(ret.refund), 0) / 100,
    taxKept: round(num(bill.tax) - taxBack / 100),
    lines: bill.items.map((item) => {
      const { cost, returnedCost } = lineCost(
        (item.batches ?? []).map((batch) => ({
          id: batch.id,
          quantity: batch.quantity,
          inventory_batches: { unit_cost: new Prisma.Decimal(batch.cost) },
        })),
        backByBatch,
      );
      const mine = back.get(item.id);
      return {
        name: productName(item.product, item.variant),
        category: item.category,
        quantity: toQuantity(item.quantity),
        returned: mine?.units ?? 0,
        // In paise, so a sale's lines add up to exactly what the sale kept.
        kept: (toPaise(item.total) - (mine?.refund ?? 0)) / 100,
        taxKept: (toPaise(item.tax) - (mine?.tax ?? 0)) / 100,
        cost: cost / 100,
        returnedCost: returnedCost / 100,
      };
    }),
  };
}

/** Sales from the start of `before` to the end of `range`, which follow one another. */
export async function loadSalesFacts(
  tx: TenantTx,
  shop: { tenantId: string; storeId: string; timeZone: string },
  before: DateRange,
  range: DateRange,
): Promise<SalesFacts> {
  const starts = shopDayStarts(before.from, range.to, shop.timeZone);
  const rangeStart = starts[(starts.length - 1) / 2]!;
  const dayAt = (n: number) => addDays(before.from, n - 1);

  // Which day a sale falls on: 1 for the first of `starts`, 2 for the next, and so on.
  const day = Prisma.sql`width_bucket(s.sold_at, ${starts}::timestamptz[])`;
  const soldFrom = (from: Date) => Prisma.sql`
    s.tenant_id = ${shop.tenantId}::uuid AND s.store_id = ${shop.storeId}::uuid
    AND s.status = 'completed'
    AND s.sold_at >= ${from}::timestamptz AND s.sold_at < ${starts[starts.length - 1]!}::timestamptz`;
  const hasReturn = Prisma.sql`EXISTS (
    SELECT 1 FROM sale_returns r
     WHERE r.tenant_id = s.tenant_id AND r.sale_id = s.id AND r.status = 'completed')`;

  // A subcategory's sales count under its main category. Categories go one level deep.
  const mainCategory = Prisma.sql`coalesce(main.name, c.name)`;

  // Postgres may reuse one plan for any store and any dates after a few runs. For these queries
  // that plan can take seconds instead of milliseconds, so have it plan for the actual dates.
  await tx.$executeRaw`SET LOCAL plan_cache_mode = force_custom_plan`;

  const days = await tx.$queryRaw<
    { day: number; orders: number; total: Prisma.Decimal; tax: Prisma.Decimal }[]
  >`
    SELECT ${day} AS day, count(*)::int orders, sum(s.total_amount) total, sum(s.tax_amount) tax
      FROM sales s WHERE ${soldFrom(starts[0]!)} AND NOT ${hasReturn}
     GROUP BY 1`;

  // Rounded batch by batch, as lineCost does. By day for profit, by variant for the range's lines.
  const costs = await tx.$queryRaw<
    { day: number | null; variant_id: string | null; cost: Prisma.Decimal }[]
  >`
    SELECT c.day, c.variant_id, sum(c.cost) cost
      FROM (SELECT ${day} AS day, b.variant_id, s.sold_at >= ${rangeStart}::timestamptz AS in_range,
                   round(b.quantity * ib.unit_cost, 2) AS cost
              FROM sales s
              JOIN sale_items i ON i.sale_id = s.id
              JOIN sale_item_batches b ON b.sale_item_id = i.id
              JOIN inventory_batches ib ON ib.id = b.batch_id
             WHERE ${soldFrom(starts[0]!)} AND NOT ${hasReturn}) c
     GROUP BY GROUPING SETS ((c.day), (c.variant_id, c.in_range))
    HAVING c.day IS NOT NULL OR c.in_range`;

  const sold = await tx.$queryRaw<
    {
      variant_id: string;
      variant: string;
      product: string;
      category: string;
      quantity: Prisma.Decimal;
      total: Prisma.Decimal;
      tax: Prisma.Decimal;
    }[]
  >`
    SELECT t.*, v.name variant, p.name product, ${mainCategory} category
      FROM (SELECT i.variant_id, sum(i.quantity) quantity, sum(i.line_total) total,
                   sum(i.tax_amount) tax
              FROM sales s JOIN sale_items i ON i.sale_id = s.id
             WHERE ${soldFrom(rangeStart)} AND NOT ${hasReturn}
             GROUP BY i.variant_id) t
      JOIN variants v ON v.id = t.variant_id
      JOIN sellables p ON p.id = v.sellable_id
      JOIN categories c ON c.id = p.category_id
      LEFT JOIN categories main ON main.id = c.parent_id`;

  const returned = await tx.$queryRaw<ReturnedBill[]>`
    SELECT ${day} AS day, s.total_amount total, s.tax_amount tax,
           (SELECT json_agg(json_build_object(
                     'id', i.id, 'quantity', i.quantity::text, 'tax', i.tax_amount::text,
                     'total', i.line_total::text, 'variant', v.name, 'product', p.name,
                     'category', ${mainCategory},
                     'batches', (SELECT json_agg(json_build_object('id', b.id,
                                          'quantity', b.quantity::text, 'cost', ib.unit_cost::text))
                                   FROM sale_item_batches b
                                   JOIN inventory_batches ib ON ib.id = b.batch_id
                                  WHERE b.sale_item_id = i.id)))
              FROM sale_items i
              JOIN variants v ON v.id = i.variant_id
              JOIN sellables p ON p.id = v.sellable_id
              JOIN categories c ON c.id = p.category_id
      LEFT JOIN categories main ON main.id = c.parent_id
             WHERE i.sale_id = s.id) items,
           (SELECT json_agg(json_build_object(
                     'value', r.value_amount::text, 'refund', r.refund_amount::text,
                     'items', (SELECT json_agg(json_build_object('sale_item_id', ri.sale_item_id,
                                        'sale_item_batch_id', ri.sale_item_batch_id,
                                        'quantity', ri.quantity::text))
                                 FROM sale_return_items ri WHERE ri.sale_return_id = r.id))
                     ORDER BY r.created_at, r.return_number)
              FROM sale_returns r
             WHERE r.tenant_id = s.tenant_id AND r.sale_id = s.id AND r.status = 'completed') returns
      FROM sales s WHERE ${soldFrom(starts[0]!)} AND ${hasReturn}`;

  const costByDay = new Map<number, number>();
  const costByVariant = new Map<string, number>();
  for (const row of costs) {
    if (row.day !== null) costByDay.set(row.day, num(row.cost));
    else if (row.variant_id !== null) costByVariant.set(row.variant_id, num(row.cost));
  }
  const rolledUp: DashboardSale[] = days.map((row) => ({
    day: dayAt(row.day),
    orders: row.orders,
    total: num(row.total),
    refunded: 0,
    taxKept: num(row.tax),
    cost: costByDay.get(row.day) ?? 0,
    lines: [],
  }));
  const withReturns = returned.map((bill) => returnedSale(bill, dayAt(bill.day)));
  const lines: DashboardLine[] = sold.map((row) => ({
    name: productName(row.product, row.variant),
    category: row.category,
    quantity: num(row.quantity),
    returned: 0,
    kept: num(row.total),
    taxKept: num(row.tax),
    cost: costByVariant.get(row.variant_id) ?? 0,
    returnedCost: 0,
  }));
  return {
    sales: [...rolledUp, ...withReturns],
    lines: [...lines, ...linesIn(withReturns, range)],
  };
}
