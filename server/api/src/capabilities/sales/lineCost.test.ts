import assert from "node:assert/strict";
import { test } from "node:test";
import { lineCost, returnedByBatch } from "./lineCost";

const batch = (id: string, quantity: number, cost: number) => ({
  id,
  quantity,
  inventory_batches: { unit_cost: { toNumber: () => cost } },
});
const back = (...items: [string, number][]) =>
  items.map(([sale_item_batch_id, quantity]) => ({
    sale_return_items: [{ sale_item_batch_id, quantity }],
  }));

test("a part return takes off the cost of the batch it came from, not the average", () => {
  // 20 kg butter sold: 10 kg bought at 200 and 10 kg at 100. The 200 ones come back.
  const batches = [batch("a", 10, 200), batch("b", 10, 100)];
  const { cost, returnedCost } = lineCost(batches, returnedByBatch(back(["a", 10])));
  assert.equal(cost, 300_000);
  assert.equal(cost - returnedCost, 100_000);
});

test("nothing returned: the whole cost stays", () => {
  assert.deepEqual(lineCost([batch("a", 5, 10), batch("b", 5, 30)], new Map()), {
    cost: 20_000,
    returnedCost: 0,
  });
});

test("a line returned in full over several goes leaves no cost, to the paisa", () => {
  const returned = returnedByBatch(back(["a", 0.333], ["a", 0.333], ["a", 0.334], ["b", 0.125]));
  const { cost, returnedCost } = lineCost(
    [batch("a", 1, 33.33), batch("b", 0.125, 7.77)],
    returned,
  );
  assert.equal(returnedCost, cost);
});
