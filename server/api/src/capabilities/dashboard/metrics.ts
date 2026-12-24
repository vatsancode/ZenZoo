/**
 * The dashboard's figures, worked out from plain facts about sales and expenses. Pure functions
 * (no database), so what the dashboard says can be checked without one. Money is in rupees,
 * rounded to two places at the same points the Sales screens round, so a total here always
 * agrees with the sales it is made of.
 */
import { addQuantities, subtractQuantity } from "@zenzoo/pricing";

export interface DateRange {
  /** Shop days, YYYY-MM-DD, both included. */
  from: string;
  to: string;
}

export interface DashboardLine {
  /** "Product" or "Product - Variant". */
  name: string;
  /** The main category: a product in a subcategory counts under the category above it. */
  category: string;
  quantity: number;
  /** Units brought back by completed returns. */
  returned: number;
  /**
   * What the shop kept for this line: what the customer was billed for it (after every discount,
   * GST included) less this line's share of the refunds. A sale's lines add up to exactly the
   * sale's total less its refunds, so anything summed from lines agrees with total revenue.
   */
  kept: number;
  /** GST collected on this line and not given back: owed to the government, so never profit. */
  taxKept: number;
  /** What all `quantity` units cost to buy, from the batches they came out of. */
  cost: number;
  /** The part of `cost` that came back with returned units, at the cost of the batches they left. */
  returnedCost: number;
}

/** One bill, or a day's bills rolled into one entry (`orders` and `cost` say what was rolled up). */
export interface DashboardSale {
  /** The shop day it was sold on. */
  day: string;
  total: number;
  /** What was paid back or credited across completed returns. */
  refunded: number;
  /** GST collected and not given back: owed to the government, so never profit. 0 if absent. */
  taxKept?: number;
  /** How many bills this stands for. 1 if absent. */
  orders?: number;
  /** What the goods that stayed sold cost to buy, when it isn't in `lines`. */
  cost?: number;
  lines: DashboardLine[];
}

/** Money spent on one day: a bill, or a stock purchase (under PURCHASES_LABEL). */
export interface DashboardExpense {
  day: string;
  total: number;
  lines: { category: string; amount: number }[];
}

/** What stock purchases are called among the spending categories. */
export const PURCHASES_LABEL = "Stock purchases";

export const round = (value: number): number => Math.round(value * 100) / 100;

export function addDays(day: string, days: number): string {
  const [y = 0, m = 1, d = 1] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function rangeDays(range: DateRange): number {
  const [fy = 0, fm = 1, fd = 1] = range.from.split("-").map(Number);
  const [ty = 0, tm = 1, td = 1] = range.to.split("-").map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000) + 1;
}

/** The stretch of the same length straight before `range`, to compare against. */
export function previousRange(range: DateRange): DateRange {
  const days = rangeDays(range);
  return { from: addDays(range.from, -days), to: addDays(range.from, -1) };
}

const within = (day: string, range: DateRange) => day >= range.from && day <= range.to;

/** Units that stayed sold, exact to three decimals (1.5 kg less 0.2 kg is 1.3, not 1.2999...). */
const keptUnits = (line: DashboardLine) => subtractQuantity(line.quantity, line.returned);

/** What the units that stayed sold cost to buy. */
const keptCost = (line: DashboardLine) => line.cost - line.returnedCost;

/** What a sale brought in once refunds are taken off. */
const kept = (sale: DashboardSale) => round(sale.total - sale.refunded);

/** What was kept after refunds, less what the goods that stayed sold cost. */
function profitOf(sale: DashboardSale): number {
  const cost = sale.cost ?? sale.lines.reduce((sum, line) => sum + keptCost(line), 0);
  return round(sale.total - sale.refunded - (sale.taxKept ?? 0) - cost);
}

const ordersOf = (sale: DashboardSale) => sale.orders ?? 1;

/** Every line sold in the range. */
export function linesIn(sales: DashboardSale[], range: DateRange): DashboardLine[] {
  return sales.filter((sale) => within(sale.day, range)).flatMap((sale) => sale.lines);
}

export interface Totals {
  revenue: number;
  orders: number;
  profit: number;
  /** Running costs: bills only. */
  expenses: number;
  /** Stock bought. Kept apart because its cost comes off profit when it sells, not when it is bought. */
  purchases: number;
  /** Profit less expenses. Purchases are left out, or stock would be counted twice. */
  net: number;
}

export function totalsFor(
  sales: DashboardSale[],
  expenses: DashboardExpense[],
  range: DateRange,
  purchases: DashboardExpense[] = [],
): Totals {
  const mine = sales.filter((sale) => within(sale.day, range));
  const revenue = round(mine.reduce((sum, sale) => sum + kept(sale), 0));
  const profit = round(mine.reduce((sum, sale) => sum + profitOf(sale), 0));
  const totalOf = (rows: DashboardExpense[]) =>
    round(rows.filter((row) => within(row.day, range)).reduce((sum, row) => sum + row.total, 0));
  const spent = totalOf(expenses);
  const orders = mine.reduce((sum, sale) => sum + ordersOf(sale), 0);
  return {
    revenue,
    orders,
    profit,
    expenses: spent,
    purchases: totalOf(purchases),
    net: round(profit - spent),
  };
}

export interface DayPoint {
  date: string;
  revenue: number;
  orders: number;
}

/** One point per day in the range, with days that had no sales filled in as zero. */
export function dailySeries(sales: DashboardSale[], range: DateRange): DayPoint[] {
  const byDate = new Map<string, DayPoint>();
  for (let date = range.from; date <= range.to; date = addDays(date, 1)) {
    byDate.set(date, { date, revenue: 0, orders: 0 });
  }
  for (const sale of sales) {
    const point = byDate.get(sale.day);
    if (point) {
      point.revenue = round(point.revenue + kept(sale));
      point.orders += ordersOf(sale);
    }
  }
  return [...byDate.values()];
}

/**
 * What was spent each day of the range, one point per day (zero days included), in the same
 * shape as the revenue series: `revenue` carries the amount and `orders` the number of bills and purchases.
 */
export function dailySpending(expenses: DashboardExpense[], range: DateRange): DayPoint[] {
  const byDate = new Map<string, DayPoint>();
  for (let date = range.from; date <= range.to; date = addDays(date, 1)) {
    byDate.set(date, { date, revenue: 0, orders: 0 });
  }
  for (const expense of expenses) {
    const point = byDate.get(expense.day);
    if (point) {
      point.revenue = round(point.revenue + expense.total);
      point.orders += 1;
    }
  }
  return [...byDate.values()];
}

export interface TopProduct {
  label: string;
  value: number;
  units: number;
}

/**
 * Best sellers by the money kept for them: after every discount, GST and refunds, like revenue.
 * Goods that came back without a full refund still count for the money that was kept.
 */
export function topProducts(lines: DashboardLine[], limit = 6): TopProduct[] {
  const totals = new Map<string, { value: number; units: number }>();
  for (const line of lines) {
    const units = keptUnits(line);
    if (units <= 0 && line.kept === 0) continue;
    const entry = totals.get(line.name) ?? { value: 0, units: 0 };
    entry.value = round(entry.value + line.kept);
    entry.units = addQuantities(entry.units, units);
    totals.set(line.name, entry);
  }
  return [...totals.entries()]
    .map(([label, entry]) => ({ label, ...entry }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
    .slice(0, limit);
}

export interface SpendingRow {
  label: string;
  value: number;
}

/** Spending by category (a bill has one category; purchases are one of their own), biggest first. */
export function spendingByCategory(expenses: DashboardExpense[], range: DateRange): SpendingRow[] {
  const totals = new Map<string, number>();
  for (const expense of expenses.filter((item) => within(item.day, range))) {
    for (const line of expense.lines) {
      totals.set(line.category, (totals.get(line.category) ?? 0) + line.amount);
    }
  }
  return [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([label, value]) => ({ label, value: round(value) }));
}

export interface CategoryRow {
  name: string;
  units: number;
  revenue: number;
  profit: number;
  /** Profit as a share of revenue, in percent. */
  margin: number;
}

/**
 * What each category sold, earned and made, after returns and every discount, GST included - so
 * the categories add up to exactly the total revenue. A category whose goods all came back still
 * shows if some of the money was kept.
 */
export function categoryBreakdown(lines: DashboardLine[]): CategoryRow[] {
  const rows = new Map<string, { units: number; revenue: number; cost: number; tax: number }>();
  for (const line of lines) {
    const units = keptUnits(line);
    if (units <= 0 && line.kept === 0) continue;
    const row = rows.get(line.category) ?? { units: 0, revenue: 0, cost: 0, tax: 0 };
    row.units = addQuantities(row.units, units);
    row.revenue = round(row.revenue + line.kept);
    row.cost += keptCost(line);
    row.tax += line.taxKept;
    rows.set(line.category, row);
  }
  return [...rows.entries()]
    .map(([name, row]) => {
      const profit = round(row.revenue - row.tax - row.cost);
      return {
        name,
        units: row.units,
        revenue: row.revenue,
        profit,
        margin: row.revenue > 0 ? Math.round((profit / row.revenue) * 1000) / 10 : 0,
      };
    })
    .sort((a, b) => b.revenue - a.revenue || a.name.localeCompare(b.name));
}

export const LOW_STOCK_AT = 10;

export interface LowStockItem {
  name: string;
  sku: string;
  quantity: number;
}

/** Stock running low or out, emptiest first. */
export function lowStock(items: LowStockItem[], limit = 6): LowStockItem[] {
  return items
    .filter((item) => item.quantity <= LOW_STOCK_AT)
    .sort((a, b) => a.quantity - b.quantity)
    .slice(0, limit);
}
