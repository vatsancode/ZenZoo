import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addDays,
  categoryBreakdown,
  dailySeries,
  dailySpending,
  previousRange,
  rangeDays,
  round,
  PURCHASES_LABEL,
  spendingByCategory,
  topProducts,
  totalsFor,
  type DashboardLine,
  type DashboardSale,
  linesIn,
} from "./metrics";

const range = { from: "2026-12-01", to: "2026-12-31" };

const line = (over: Partial<DashboardLine> = {}): DashboardLine => ({
  name: "milker",
  category: "Dairy",
  quantity: 1,
  returned: 0,
  kept: 60,
  taxKept: 0,
  cost: 40,
  returnedCost: 0,
  ...over,
});

/** A sale whose total is what its lines were billed, as the database enforces. */
const sale = (lines: DashboardLine[], refunded = 0, day = "2026-12-09"): DashboardSale => ({
  day,
  total: round(lines.reduce((sum, item) => sum + item.kept, 0) + refunded),
  refunded,
  taxKept: round(lines.reduce((sum, item) => sum + item.taxKept, 0)),
  lines,
});

const addUp = (rows: { revenue: number }[]) => round(rows.reduce((sum, r) => sum + r.revenue, 0));

test("GST is in category revenue but never in its profit", () => {
  const [row] = categoryBreakdown(linesIn([sale([line({ taxKept: 9.16 })])], range));
  assert.equal(row!.revenue, 60);
  assert.equal(row!.profit, 10.84);
});

test("no GST: category profit is the money less the cost", () => {
  assert.equal(categoryBreakdown(linesIn([sale([line()])], range))[0]!.profit, 20);
});

test("a line returned and refunded in full leaves nothing behind", () => {
  const sales = [sale([line({ returned: 1, returnedCost: 40, kept: 0 })], 60)];
  assert.deepEqual(categoryBreakdown(linesIn(sales, range)), []);
  assert.deepEqual(topProducts(linesIn(sales, range)), []);
  assert.equal(totalsFor(sales, [], range).revenue, 0);
});

test("goods back with only part of the money refunded: the money kept still counts", () => {
  // Worth 3630, refunded 1000: 2630 stays with the shop though no unit stayed sold.
  const sales = [sale([line({ returned: 1, returnedCost: 40, kept: 2630 })], 1000)];
  const rows = categoryBreakdown(linesIn(sales, range));
  assert.equal(rows[0]!.revenue, 2630);
  assert.equal(rows[0]!.units, 0);
  assert.equal(rows[0]!.profit, 2630);
  assert.equal(addUp(rows), totalsFor(sales, [], range).revenue);
  assert.deepEqual(topProducts(linesIn(sales, range)), [
    { label: "milker", value: 2630, units: 0 },
  ]);
});

test("categories, products and days all add up to total revenue, to the paisa", () => {
  const sales = Array.from({ length: 300 }, (_, i) =>
    sale(
      [
        line({ category: "A", name: "a", kept: 33.33, quantity: 3, returned: i % 3, cost: 10.01 }),
        line({ category: "B", name: "b", kept: 0.1, quantity: 0.1, cost: 0.03 }),
        line({ category: "C", name: "c", kept: 19.99, taxKept: 3.04 }),
      ],
      i % 3 ? 11.11 : 0,
      addDays("2026-12-01", i % 31),
    ),
  );
  const { revenue } = totalsFor(sales, [], range);
  assert.equal(revenue, 16026);
  assert.equal(addUp(categoryBreakdown(linesIn(sales, range))), revenue);
  assert.equal(round(topProducts(linesIn(sales, range)).reduce((s, r) => s + r.value, 0)), revenue);
  assert.equal(addUp(dailySeries(sales, range)), revenue);
});

test("part quantities add up without float noise", () => {
  const sales = [sale([line({ quantity: 0.1 })]), sale([line({ quantity: 1.5, returned: 1.3 })])];
  assert.equal(categoryBreakdown(linesIn(sales, range))[0]!.units, 0.3);
  assert.equal(topProducts(linesIn(sales, range))[0]!.units, 0.3);
});

test("a free item is counted in units and adds no money", () => {
  const rows = categoryBreakdown(linesIn([sale([line({ kept: 0, quantity: 2 })])], range));
  assert.deepEqual([rows[0]!.units, rows[0]!.revenue, rows[0]!.margin], [2, 0, 0]);
});

test("equal top products keep a steady order", () => {
  const items = ["b", "a"].map((name) => sale([line({ name })]));
  assert.deepEqual(
    topProducts(linesIn(items, range)).map((row) => row.label),
    ["a", "b"],
  );
});

test("the period before has the same length and ends the day before, across odd calendars", () => {
  const before = (from: string, to: string) => {
    const got = previousRange({ from, to });
    assert.equal(rangeDays(got), rangeDays({ from, to }));
    assert.equal(addDays(got.to, 1), from);
    return `${got.from} ${got.to}`;
  };
  assert.equal(before("2026-12-23", "2026-12-23"), "2026-12-22 2026-12-22");
  assert.equal(before("2027-01-01", "2027-01-07"), "2026-12-25 2026-12-31");
  assert.equal(before("2028-03-01", "2028-03-01"), "2028-02-29 2028-02-29"); // leap year
  assert.equal(before("2027-03-01", "2027-03-31"), "2027-01-29 2027-02-28");
  assert.equal(before("2026-03-08", "2026-03-14"), "2026-03-01 2026-03-07"); // a US clock change
  assert.equal(before("2026-01-01", "2026-12-31"), "2025-01-01 2025-12-31");
});

test("only days inside the range count, both ends included, with quiet days as zero", () => {
  const week = { from: "2026-12-05", to: "2026-12-07" };
  const sales = ["2026-12-04", "2026-12-05", "2026-12-07", "2026-12-08"].map((day) =>
    sale([line()], 0, day),
  );
  assert.deepEqual(dailySeries(sales, week), [
    { date: "2026-12-05", revenue: 60, orders: 1 },
    { date: "2026-12-06", revenue: 0, orders: 0 },
    { date: "2026-12-07", revenue: 60, orders: 1 },
  ]);
  assert.equal(totalsFor(sales, [], week).orders, 2);
});

test("purchases count as spending but never touch expenses, profit or net", () => {
  const day = range.from;
  const bills = [{ day, total: 100.1, lines: [{ category: "Rent", amount: 100.1 }] }];
  const bought = [{ day, total: 250.2, lines: [{ category: PURCHASES_LABEL, amount: 250.2 }] }];
  const outside = { ...bought[0]!, day: addDays(range.to, 1) };
  const without = totalsFor([], bills, range);
  const totals = totalsFor([], bills, range, [...bought, outside]);
  assert.deepEqual(totals, { ...without, purchases: 250.2 });
  assert.deepEqual(spendingByCategory([...bills, ...bought, outside], range), [
    { label: PURCHASES_LABEL, value: 250.2 },
    { label: "Rent", value: 100.1 },
  ]);
});

test("spending: days and categories both add up to total expenses, however many there are", () => {
  const expenses = Array.from({ length: 40 }, (_, i) => ({
    day: addDays("2026-12-01", i % 31),
    total: 10.1 + i,
    lines: [{ category: `c${i % 9}`, amount: 10.1 + i }],
  }));
  const { expenses: spent } = totalsFor([], expenses, range);
  const rows = spendingByCategory(expenses, range);
  assert.equal(rows.length, 9);
  assert.equal(round(rows.reduce((sum, row) => sum + row.value, 0)), spent);
  assert.equal(addUp(dailySpending(expenses, range)), spent);
});

test("profit after a part return uses the cost of the units that came back", () => {
  // 20 kg sold at 500 (10 bought at 200, 10 at 100); the 10 bought at 200 come back.
  const sales = [
    sale([line({ quantity: 20, returned: 10, kept: 5000, cost: 3000, returnedCost: 2000 })], 5000),
  ];
  assert.equal(totalsFor(sales, [], range).profit, 4000);
  assert.equal(categoryBreakdown(linesIn(sales, range))[0]!.profit, 4000);
});

test("a day's bills rolled into one entry count the same as the bills one by one", () => {
  const range = { from: "2026-12-01", to: "2026-12-02" };
  const bills: DashboardSale[] = [
    { day: "2026-12-01", total: 100.1, refunded: 0, taxKept: 4.76, lines: [line({ cost: 60.05 })] },
    { day: "2026-12-01", total: 50.25, refunded: 0, taxKept: 0, lines: [line({ cost: 20.1 })] },
  ];
  const rolled: DashboardSale[] = [
    {
      day: "2026-12-01",
      orders: 2,
      total: 150.35,
      refunded: 0,
      taxKept: 4.76,
      cost: 80.15,
      lines: [],
    },
  ];
  assert.deepEqual(totalsFor(rolled, [], range), totalsFor(bills, [], range));
  assert.deepEqual(dailySeries(rolled, range), dailySeries(bills, range));
  assert.equal(totalsFor(rolled, [], range).orders, 2);
});
