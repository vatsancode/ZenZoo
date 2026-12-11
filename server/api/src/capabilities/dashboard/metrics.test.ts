import assert from "node:assert/strict";
import { test } from "node:test";
import { categoryBreakdown } from "./metrics";

const range = { from: "2026-12-01", to: "2026-12-31" };
const sale = (includedTax: number, returned = 0) => ({
  day: "2026-12-09",
  total: 60,
  refunded: 0,
  subtotal: 60,
  lineDiscounts: 0,
  billDiscount: 0,
  lines: [
    {
      name: "milker",
      category: "Dairy",
      quantity: 1,
      returned,
      unitPrice: 60,
      ownDiscount: 0,
      cost: 40,
      includedTax,
    },
  ],
});

test("GST inside prices is not category profit", () => {
  const [row] = categoryBreakdown([sale(9.16)], range);
  assert.equal(row!.revenue, 60);
  assert.equal(row!.profit, 10.84);
});

test("no GST: category profit is unchanged", () => {
  assert.equal(categoryBreakdown([sale(0)], range)[0]!.profit, 20);
});

test("a returned line takes its GST out with it", () => {
  assert.deepEqual(categoryBreakdown([sale(9.16, 1)], range), []);
});
